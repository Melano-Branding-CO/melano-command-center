// Pure delivery state machine; no AI, database client or network imports.
export type ReceiptRow = {
  run_id: string;
  trace_id: string;
  state: "pending" | "sending" | "confirmed";
  attempt: number;
  lease_until: string | null;
  execution_id: string | null;
  http: number | null;
};
export type Ack = { confirmed: boolean; http: number | null; execution_id?: string | null };
export type ReceiptResult = {
  state: "pending" | "busy" | "confirmed" | "skipped";
  execution_id: string | null;
  audit_logged: boolean;
};
export interface ReceiptStore {
  read(): Promise<ReceiptRow | null>;
  claim(row: ReceiptRow, leaseUntil: string): Promise<boolean>;
  finish(attempt: number, ack: Ack): Promise<boolean>;
  audit(row: ReceiptRow): Promise<void>;
}
const pending: ReceiptResult = { state: "pending", execution_id: null, audit_logged: false };
export const skipped: ReceiptResult = { ...pending, state: "skipped" };
const busy: ReceiptResult = { ...pending, state: "busy" };

export async function deliverMeetingReceipt(
  store: ReceiptStore,
  send: (traceId: string, runId: string) => Promise<Ack>,
  now = Date.now,
): Promise<ReceiptResult> {
  const audit = async (row: ReceiptRow): Promise<ReceiptResult> => {
    const result: ReceiptResult = { state: "confirmed", execution_id: row.execution_id, audit_logged: false };
    try {
      await store.audit(row);
      return { ...result, audit_logged: true };
    } catch {
      // Canonical ACK is already durable. Recovery repairs only the audit log.
      return result;
    }
  };
  const row = await store.read();
  if (!row) return skipped;
  if (row.state === "confirmed") return audit(row);
  if (row.state === "sending" && Date.parse(row.lease_until ?? "") > now()) return busy;
  // Atomic compare-and-set in the adapter. The lease exceeds the 20s HTTP timeout.
  if (!(await store.claim(row, new Date(now() + 60_000).toISOString()))) return busy;
  let ack: Ack;
  try {
    ack = await send(row.trace_id, row.run_id);
  } catch {
    ack = { confirmed: false, http: null };
  }
  // Defense in depth: only a validated execution id can become confirmed.
  ack = {
    confirmed: ack.confirmed && typeof ack.execution_id === "string" &&
      /^[0-9]{1,30}$/.test(ack.execution_id) && ack.http === 200,
    http: ack.http,
    execution_id: ack.execution_id ?? null,
  };
  // Fencing token: an expired attempt cannot overwrite a newer attempt.
  if (!(await store.finish(row.attempt + 1, ack))) return busy;
  if (!ack.confirmed) return pending;
  return audit({ ...row, state: "confirmed", attempt: row.attempt + 1,
    execution_id: ack.execution_id ?? null, http: ack.http, lease_until: null });
}
