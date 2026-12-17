import type { supabaseAdmin } from "../integrations/supabase/client.server";
import type { Json } from "../integrations/supabase/types";
import { notifyMelania } from "./n8n.server.ts";

type DB = typeof supabaseAdmin;
type Fields = Record<string, Json | undefined>;

export function deliverySeed(code: string, org: string) {
  if (code !== "MELANIA" || !org || org !== process.env["MELANIA_N8N_ORG_ID"]) return {};
  return { n8n_state: "pending", n8n_version: crypto.randomUUID() };
}

// Server only. Recovery reads an existing run and never imports the AI gateway.
// A resend requires the specific version observed during operator reconciliation.
export async function deliverMelania(db: DB, org: string, id: string, retryVersion?: string) {
  if (!org || org !== process.env["MELANIA_N8N_ORG_ID"]) return "disabled";
  try {
    const { data: run, error } = await db
      .from("agent_runs")
      .select("id,agent_id,meeting_id,input,trace_id")
      .eq("organization_id", org)
      .eq("id", id)
      .eq("status", "SUCCESS")
      .maybeSingle();
    if (error || !run?.trace_id) throw Error("run");
    const trace = run.trace_id;
    const input = run.input as Fields | null;
    const version = input?.["n8n_version"];
    const state = input?.["n8n_state"];
    if (typeof version !== "string" || input?.["agent_code"] !== "MELANIA") return "disabled";
    const agent = await db
      .from("agents")
      .select("id")
      .eq("id", run.agent_id)
      .eq("organization_id", org)
      .eq("code", "MELANIA")
      .eq("enabled", true)
      .single();
    if (agent.error || !agent.data) throw Error("agent");
    if (input["consolidation"] === true) {
      if (!run.meeting_id) throw Error("meeting");
      const meeting = await db
        .from("executive_meetings")
        .select("id")
        .eq("organization_id", org)
        .eq("id", run.meeting_id)
        .eq("trace_id", trace)
        .eq("status", "COMPLETED")
        .single();
      if (meeting.error || !meeting.data) throw Error("meeting");
    }

    async function save(expected: string, next: Fields) {
      const result = await db
        .from("agent_runs")
        .update({ input: next })
        .eq("organization_id", org)
        .eq("id", id)
        .eq("status", "SUCCESS")
        .eq("trace_id", trace)
        .eq("input->>n8n_version", expected)
        .select("id")
        .maybeSingle();
      if (result.error) throw Error("write");
      return !!result.data;
    }

    // Separate durable receipt from the audit projection. One immutable log per attempt.
    async function audit(snapshot: Fields, attempt: string, expected = attempt) {
      const receipt = snapshot["n8n_receipt"] as Fields;
      const confirmed = receipt["confirmed"] === true;
      const log = await db.from("activity_logs").upsert(
        {
          id: attempt,
          organization_id: org,
          actor_type: "agent",
          actor_agent: run!.agent_id,
          action: confirmed ? "melania.n8n.confirmed" : "melania.n8n.unconfirmed",
          entity_type: run!.meeting_id ? "executive_meeting" : "agent",
          entity_id: run!.meeting_id ?? run!.agent_id,
          trace_id: trace,
          detail: { run_id: id, meeting_id: run!.meeting_id, ...receipt },
        },
        { onConflict: "id", ignoreDuplicates: true },
      );
      if (log.error) throw Error("audit");
      const final = confirmed ? "confirmed" : "unconfirmed";
      if (
        !(await save(expected, { ...snapshot, n8n_state: final, n8n_version: crypto.randomUUID() }))
      )
        return "stale";
      if (!confirmed) console.warn("[melania.n8n] unconfirmed", id, trace);
      return final;
    }

    if (state === "confirmed") return "confirmed";
    if (state === "audit_pending") return await audit(input, version);
    if (state === "sending") {
      // A fallback log may have committed while the runs table was unavailable.
      const attempt = input["n8n_log_id"];
      if (typeof attempt !== "string") throw Error("attempt");
      const logged = await db
        .from("activity_logs")
        .select("detail,action")
        .eq("organization_id", org)
        .eq("id", attempt)
        .eq("actor_agent", run.agent_id)
        .eq("trace_id", trace)
        .maybeSingle();
      if (logged.error) throw Error("log lookup");
      if (logged.data) {
        const detail = logged.data.detail as Fields;
        if (
          detail["run_id"] !== id ||
          logged.data.action !==
            (detail["confirmed"] === true ? "melania.n8n.confirmed" : "melania.n8n.unconfirmed")
        )
          throw Error("mismatched receipt");
        return await audit({ ...input, n8n_receipt: detail }, attempt, version);
      }
    }
    if (state !== "pending") {
      if (state !== "unconfirmed" && state !== "sending") throw Error("state");
      if (retryVersion !== version) return "reconcile";
      const started = Date.parse(String(input["n8n_started"]));
      if (!Number.isFinite(started) || Date.now() - started < 120_000) return "busy";
    } else if (retryVersion !== undefined) return "stale";

    const claim = crypto.randomUUID();
    const attempt = crypto.randomUUID();
    const sending = {
      ...input,
      n8n_log_id: attempt,
      n8n_state: "sending",
      n8n_version: claim,
      n8n_started: new Date().toISOString(),
      n8n_receipt: null,
      n8n_attempts: Number(input["n8n_attempts"] ?? 0) + 1,
    };
    if (!(await save(version, sending))) return "busy";
    const receipt = await notifyMelania(trace, id);
    const snapshot = {
      ...sending,
      n8n_state: "audit_pending",
      n8n_version: attempt,
      n8n_receipt: { ...receipt, received_at: new Date().toISOString() },
    };
    // Retry storage only, including when a write committed but its response was lost.
    for (let i = 0; i < 3; i++) {
      try {
        if (!(await save(claim, snapshot))) return "reconcile";
        break;
      } catch {
        if (i === 2) return await audit(snapshot, attempt, claim);
        await new Promise((resolve) => setTimeout(resolve, 50 * (i + 1)));
      }
    }
    return await audit(snapshot, attempt);
  } catch {
    console.error("[melania.n8n] recovery required", id);
    return "recovery_required";
  }
}
