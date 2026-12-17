import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { deliverMelania } from "../src/lib/melania-delivery.server.ts";

// Node 24. Only the database, AI, context summary and HTTP transport are simulated.
const stubs = new Map([
  ["@/integrations/supabase/client.server", "export const supabaseAdmin = globalThis.fakeDb"],
  [
    "./ai-gateway.server",
    `export const AI_MODEL="fake", gatewayCredential=()=>"",
    requestAiCompletion=(...args)=>globalThis.model(...args)`,
  ],
  ["./ai-status.server", "export function requireAiConfiguration(){}"],
  ["./revenue-summary", "export function summarizeRevenue(){return {}}"],
]);
const hooks = registerHooks({
  resolve(name, context, next) {
    if (stubs.has(name))
      return {
        shortCircuit: true,
        url: "data:text/javascript," + encodeURIComponent(stubs.get(name)),
      };
    return next(name === "./operational-guards" ? name + ".ts" : name, context);
  },
});
const workflow = JSON.parse(readFileSync(new URL("../n8n/melania-run-v1.json", import.meta.url)));
const diagnose = new Function(
  "$input",
  "$execution",
  workflow.nodes.find((n) => n.name === "Diagnostico").parameters.jsCode,
);
let tables, calls, sent, fault, invalid, failAudit, failSave, failFinish;
const org = crypto.randomUUID(),
  agent = crypto.randomUUID();
const db = (globalThis.fakeDb = {
  rpc: async () => ({ data: { saved_items: [] } }),
  from(table) {
    const rows = (tables[table] ??= []);
    const filters = [];
    let op, value, single;
    return {
      select() {
        return this;
      },
      order() {
        return this;
      },
      limit() {
        return this;
      },
      not() {
        return this;
      },
      range() {
        return this;
      },
      neq(k, v) {
        filters.push((x) => x[k] !== v);
        return this;
      },
      eq(k, v) {
        filters.push((x) => k.split("->>").reduce((a, b) => a?.[b], x) === v);
        return this;
      },
      insert(x) {
        op = "insert";
        value = x;
        return this;
      },
      update(x) {
        op = "update";
        value = x;
        return this;
      },
      upsert(x, opts) {
        assert.ok(opts.ignoreDuplicates);
        op = "upsert";
        value = x;
        return this;
      },
      single() {
        single = true;
        return this;
      },
      maybeSingle() {
        single = true;
        return this;
      },
      throwOnError() {
        return this;
      },
      then(resolve, reject) {
        try {
          let out = rows.filter((x) => filters.every((f) => f(x)));
          if (op === "upsert" && failAudit) return resolve({ error: { message: "audit" } });
          if (op === "update" && value.input?.n8n_state === "audit_pending" && failSave-- > 0)
            return resolve({ error: { message: "storage" } });
          if (op === "update" && value.input?.n8n_state === "confirmed" && failFinish)
            return resolve({ error: { message: "finish" } });
          if (op === "insert" || op === "upsert") {
            const row = { id: crypto.randomUUID(), ...value };
            if (!rows.some((r) => r.id === row.id)) rows.push(row);
            out = [row];
          }
          if (op === "update") for (const row of out) Object.assign(row, value);
          resolve({ data: structuredClone(single ? (out[0] ?? null) : out), error: null });
        } catch (e) {
          reject(e);
        }
      },
    };
  },
});
const { runAgentServer, runExecutiveMeetingServer } =
  await import("../src/lib/melano-ai.server.ts");
hooks.deregister();
const meeting = () => runExecutiveMeetingServer({ orgId: org, trigger: "schedule" });
const individual = () => runAgentServer(agent, org);
const recover = (id, v) => deliverMelania(db, org, id, v);
const logs = () => tables.activity_logs.filter((l) => l.action.startsWith("melania.n8n."));
const run = (id) => tables.agent_runs.find((r) => r.id === id);
beforeEach(() => {
  Object.assign(process.env, {
    MELANIA_N8N_ORG_ID: org,
    N8N_BASE_URL: "https://example.invalid",
    N8N_WEBHOOK_TOKEN: "fake",
  });
  tables = {
    agents: ["MELANIA", "CRO"].map((code) => ({
      code,
      id: code === "MELANIA" ? agent : crypto.randomUUID(),
      enabled: true,
      organization_id: org,
      status: "ACTIVE",
      system_prompt: "secret",
      name: code,
    })),
  };
  calls = failSave = 0;
  sent = [];
  fault = invalid = failAudit = failFinish = false;
  globalThis.model = async (system) => {
    calls++;
    const output = system.includes("Consolidá")
      ? invalid
        ? {}
        : { summary: "secret", top3: [], decisions: [] }
      : { situation: "secret", proposed_action: "secret" };
    return { text: JSON.stringify(output), tokens: 50, ms: 10, model: "fake" };
  };
  globalThis.fetch = async (_, opts) => {
    const body = JSON.parse(opts.body);
    sent.push(body);
    if (fault === "timeout") throw Error("timeout");
    const [{ json }] = diagnose({ first: () => ({ json: { body } }) }, { id: 123 });
    if (fault) json.body[fault] = "wrong";
    return Response.json(json.body, { status: json.code });
  };
});
for (const [label, start, count] of [
  ["meeting", meeting, 2],
  ["individual", individual, 1],
]) {
  test(label + " binds the actual run to the original trace", async () => {
    const r = await start(),
      id = r.consolidationId ?? r.runId;
    assert.deepEqual(sent, [
      { agent: "MELANIA", event: "melania.run.completed", run_id: id, trace_id: r.traceId },
    ]);
    assert.equal(run(id).meeting_id, r.meetingId);
    assert.equal(run(id).status, "SUCCESS");
    assert.equal(logs()[0].detail.execution_id, "123");
    assert.equal(logs()[0].entity_id, r.meetingId ?? agent);
    assert.equal(await recover(id), "confirmed");
    assert.deepEqual([calls, sent.length, logs().length], [count, 1, 1]);
  });
  test(label + " repairs audit without HTTP or AI", async () => {
    failAudit = true;
    const r = await start(),
      id = r.consolidationId ?? r.runId;
    assert.equal(run(id).input.n8n_receipt.execution_id, "123");
    assert.equal(run(id).input.n8n_state, "audit_pending");
    if (r.meetingId) assert.equal(tables.executive_meetings[0].status, "COMPLETED");
    failAudit = false;
    await Promise.all([recover(id), recover(id)]);
    assert.deepEqual([calls, sent.length, logs().length], [count, 1, 1]);
    assert.equal(run(id).input.n8n_state, "confirmed");
  });
}
for (const faultName of ["trace_id", "run_id", "executionId", "timeout"]) {
  test(faultName + " cannot confirm or auto-replay", async () => {
    fault = faultName;
    const { consolidationId: id } = await meeting();
    assert.equal(logs()[0].action, "melania.n8n.unconfirmed");
    assert.equal(await recover(id), "reconcile");
    assert.equal(await recover(id, run(id).input.n8n_version), "busy");
    assert.deepEqual([sent.length, calls], [1, 2]);
  });
}
test("one authorized retry per reconciled version", async () => {
  fault = "timeout";
  const { runId: id } = await individual();
  fault = false;
  const input = run(id).input,
    v = input.n8n_version;
  input.n8n_started = new Date(0).toISOString();
  await Promise.all([recover(id, v), recover(id, v)]);
  assert.deepEqual(sent, [sent[0], sent[0]]);
  assert.deepEqual([calls, logs().length, input.n8n_attempts], [1, 2, 1]);
  assert.equal(run(id).input.n8n_state, "confirmed");
});
test("transient receipt storage failure retries storage only", async () => {
  failSave = 2;
  const { runId: id } = await individual();
  assert.deepEqual([sent.length, calls, run(id).input.n8n_state], [1, 1, "confirmed"]);
});
test("persistent storage failure leaves a durable claim", async () => {
  failSave = 3;
  failAudit = true;
  const { runId: id } = await individual();
  assert.equal(await recover(id), "reconcile");
  assert.deepEqual([sent.length, calls, run(id).input.n8n_state], [1, 1, "sending"]);
});
test("lost final write does not duplicate the log", async () => {
  failFinish = true;
  const { runId: id } = await individual();
  failFinish = false;
  assert.equal(await recover(id), "confirmed");
  assert.deepEqual([sent.length, calls, logs().length], [1, 1, 1]);
});
test("invalid consolidation never notifies", async () => {
  invalid = true;
  await assert.rejects(meeting, /formato/);
  assert.equal(tables.agent_runs.at(-1).status, "FAILED");
  assert.equal(sent.length, 0);
});
test("no MELANIA blocks configured meeting before billing", async () => {
  tables.agents.shift();
  await assert.rejects(meeting, /MELANIA/);
  assert.equal(calls, 0);
});
test("another organization remains outside dispatch scope", async () => {
  process.env.MELANIA_N8N_ORG_ID = crypto.randomUUID();
  await meeting();
  await individual();
  assert.equal(sent.length, 0);
});

test("fallback log recovers when receipt and final update fail", async () => {
  failSave = 3;
  failFinish = true;
  const { runId: id } = await individual();
  assert.equal(logs()[0].detail.execution_id, "123");
  failFinish = false;
  assert.equal(await recover(id), "confirmed");
  assert.deepEqual([sent.length, calls, logs().length], [1, 1, 1]);
});
test("incomplete meeting cannot dispatch on recovery", async () => {
  const { consolidationId: id } = await meeting();
  tables.executive_meetings[0].status = "FAILED";
  run(id).input.n8n_state = "pending";
  assert.equal(await recover(id), "recovery_required");
  assert.equal(sent.length, 1);
});
