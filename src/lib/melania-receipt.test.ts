import { test } from "node:test";
import assert from "node:assert/strict";
import { deliverMeetingReceipt, type Ack, type ReceiptRow, type ReceiptStore } from "./melania-receipt.ts";

const ack: Ack = { confirmed: true, http: 200, execution_id: "21" };
function fixture() {
  let row: ReceiptRow = { run_id: "run", trace_id: "trace", state: "pending", attempt: 0,
    lease_until: null, execution_id: null, http: null };
  let auditFails = false, finishFails = false, missing = false, calls = 0, time = 0;
  const logs = new Map<string, string | null>();
  const store: ReceiptStore = {
    async read() { return missing ? null : { ...row }; },
    async claim(old, lease_until) {
      if (row.attempt !== old.attempt || row.state !== old.state) return false;
      row = { ...row, state: "sending", attempt: row.attempt + 1, lease_until };
      return true;
    },
    async finish(attempt, a) {
      if (finishFails) throw Error("db unavailable");
      if (row.attempt !== attempt || row.state !== "sending") return false;
      row = { ...row, state: a.confirmed ? "confirmed" : "pending", lease_until: null,
        execution_id: a.confirmed ? a.execution_id! : null, http: a.http };
      return true;
    },
    async audit(r) {
      if (auditFails) throw Error("log unavailable");
      logs.set(r.run_id, r.execution_id);
    },
  };
  const deliver = (send: (t: string, r: string) => Promise<Ack> = async () => ack) =>
    deliverMeetingReceipt(store, async (t, r) => { calls++; assert.equal(t, "trace"); assert.equal(r, "run"); return send(t,r); }, () => time);
  return { deliver, logs, row: () => row, calls: () => calls, tick: (ms: number) => {time += ms;},
    auditFails: (v: boolean) => { auditFails = v; }, finishFails: (v: boolean) => {finishFails = v;},
    missing: () => {missing = true;} };
}
test("success is durable; repeated recovery never resends", async () => {
  const f = fixture();
  assert.deepEqual(await f.deliver(), {state:"confirmed",execution_id:"21",audit_logged:true});
  assert.equal((await f.deliver()).state,"confirmed"); assert.equal(f.calls(),1); assert.equal(f.logs.size,1);
});
test("transport failure is recoverable with the same run and trace", async () => {
  const f = fixture();
  assert.equal((await f.deliver(async()=>{throw Error("timeout");})).state,"pending");
  assert.equal((await f.deliver()).state,"confirmed"); assert.equal(f.calls(),2); assert.equal(f.row().attempt,2);
});
test("HTTP and invalid execution IDs cannot confirm", async () => {
  for (const a of [{confirmed:true,http:202,execution_id:"21"}, {confirmed:true,http:200,execution_id:"bad"},
    {confirmed:false,http:200,execution_id:"21"}, {confirmed:false,http:401}, {confirmed:false,http:404}]) {
    const f=fixture(); assert.equal((await f.deliver(async()=>a)).state,"pending"); assert.equal(f.logs.size,0);
  }
});
test("parallel deliveries obtain one claim", async () => {
  const f=fixture(); let release!: (a: Ack)=>void;
  const waiting=new Promise<Ack>(r=>{release=r;});
  const first=f.deliver(()=>waiting); await new Promise(r=>setImmediate(r));
  assert.equal((await f.deliver()).state,"busy"); release(ack);
  assert.equal((await first).state,"confirmed"); assert.equal(f.calls(),1);
});
test("lost durable write after receiver success: lease permits recovery", async () => {
  const f=fixture(); f.finishFails(true); await assert.rejects(f.deliver(),/db unavailable/);
  assert.equal((await f.deliver()).state,"busy"); f.finishFails(false); f.tick(60_001);
  assert.equal((await f.deliver()).state,"confirmed"); assert.equal(f.calls(),2); assert.equal(f.logs.size,1);
});
test("late acknowledgement from expired attempt cannot overwrite winner", async () => {
  const f=fixture(); let release!: (a: Ack)=>void;
  const first=f.deliver(()=>new Promise<Ack>(r=>{release=r;})); await new Promise(r=>setImmediate(r));
  f.tick(60_001); assert.equal((await f.deliver()).state,"confirmed");
  release({...ack,execution_id:"99"}); assert.equal((await first).state,"busy");
  assert.equal(f.row().execution_id,"21"); assert.equal(f.logs.get("run"),"21");
});
test("audit failure can be repaired without re-notification", async () => {
  const f=fixture(); f.auditFails(true);
  assert.deepEqual(await f.deliver(),{state:"confirmed",execution_id:"21",audit_logged:false});
  f.auditFails(false); assert.equal((await f.deliver()).audit_logged,true); assert.equal(f.calls(),1);
});
test("no persisted intent never sends", async () => {
  const f=fixture(); f.missing(); assert.equal((await f.deliver()).state,"skipped"); assert.equal(f.calls(),0);
});
