import { supabaseAdmin as db } from "@/integrations/supabase/client.server";
import { checked } from "./operational-guards";
import { notifyMelania } from "./n8n.server";
import { deliverMeetingReceipt, skipped, type ReceiptResult } from "./melania-receipt";

export async function prepareMeetingReceipt(organizationId: string, meetingId: string,
  agentId: string, traceId: string, runId: string) {
  await checked(db.from("melania_meeting_receipts").insert({
    organization_id: organizationId, meeting_id: meetingId, agent_id: agentId,
    trace_id: traceId, run_id: runId,
  }));
}

// Only call from the trusted meeting runner or the authenticated admin recovery function.
export async function recoverMeetingReceiptServer(organizationId: string, meetingId: string): Promise<ReceiptResult> {
  if (process.env["MELANIA_N8N_ORG_ID"] !== organizationId) return skipped;
  const { data: intent } = await checked(db.from("melania_meeting_receipts")
    .select("*").eq("organization_id", organizationId).eq("meeting_id", meetingId).maybeSingle());
  if (!intent) return skipped;
  const [{ data: meeting }, { data: run }] = await Promise.all([
    checked(db.from("executive_meetings").select("id").eq("id", meetingId)
      .eq("organization_id", organizationId).eq("trace_id", intent.trace_id)
      .eq("status", "COMPLETED").eq("is_demo", false).maybeSingle()),
    checked(db.from("agent_runs").select("id").eq("id", intent.run_id)
      .eq("organization_id", organizationId).eq("meeting_id", meetingId)
      .eq("agent_id", intent.agent_id).eq("trace_id", intent.trace_id)
      .eq("status", "SUCCESS").maybeSingle()),
  ]);
  if (!meeting || !run) return skipped;
  const scoped = () => db.from("melania_meeting_receipts");
  return deliverMeetingReceipt({
    async read() {
      const { data } = await checked(scoped().select("*")
        .eq("organization_id", organizationId).eq("run_id", intent.run_id).maybeSingle());
      return data;
    },
    async claim(row, leaseUntil) {
      const { data } = await checked(scoped().update({ state: "sending",
        attempt: row.attempt + 1, lease_until: leaseUntil })
        .eq("organization_id", organizationId).eq("run_id", intent.run_id)
        .eq("state", row.state).eq("attempt", row.attempt).select("run_id").maybeSingle());
      return !!data;
    },
    async finish(attempt, ack) {
      const { data } = await checked(scoped().update({ state: ack.confirmed ? "confirmed" : "pending",
        lease_until: null, execution_id: ack.confirmed ? ack.execution_id : null, http: ack.http })
        .eq("organization_id", organizationId).eq("run_id", intent.run_id)
        .eq("state", "sending").eq("attempt", attempt).select("run_id").maybeSingle());
      return !!data;
    },
    async audit(row) {
      // One stable log id per run. Do not overwrite an existing log.
      await checked(db.from("activity_logs").upsert({ id: row.run_id,
        organization_id: organizationId, actor_type: "agent", actor_agent: intent.agent_id,
        action: "melania.n8n.confirmed", entity_type: "executive_meeting", entity_id: meetingId,
        trace_id: row.trace_id, detail: { run_id: row.run_id, meeting_id: meetingId,
          confirmed: true, execution_id: row.execution_id, http: row.http },
      }, { onConflict: "id", ignoreDuplicates: true }));
      // Verify the existing log if ON CONFLICT ignored an insert.
      const { data: log } = await checked(db.from("activity_logs").select("id")
        .eq("id", row.run_id).eq("organization_id", organizationId)
        .eq("trace_id", row.trace_id).eq("entity_id", meetingId)
        .eq("action", "melania.n8n.confirmed")
        .eq("detail->>run_id", row.run_id).eq("detail->>execution_id", row.execution_id!)
        .maybeSingle());
      if (!log) throw new Error("No se pudo verificar el log de confirmación");
    },
  }, notifyMelania);
}
