import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, Empty } from "@/components/melano/shell";
import { StatusBadge, ModePill } from "@/components/melano/badges";
import { fmtDate, useOrg, useMyRole } from "@/lib/melano";
import { useOrgRows, useRowById } from "@/lib/melano-queries";
import { AiStatusNotice, useAiStatus } from "@/components/melano/operational-controls";
import { runAgentNow } from "@/lib/melano.functions";

export const Route = createFileRoute("/_authenticated/agents/$agentId")({
  head: () => ({
    meta: [
      { title: "Agente — MELANO INC" },
      { name: "description", content: "Detalle, permisos y últimas ejecuciones del agente." },
      { property: "og:title", content: "Agente — MELANO INC" },
      { property: "og:description", content: "Detalle ejecutivo del agente de MELANO INC." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AgentDetail,
});

type AgentRow = {
  id: string;
  enabled: boolean;
  code: string;
  name: string;
  role: string;
  objective: string;
  status: string;
  execution_mode: string;
  last_run_at: string | null;
  last_result: string | null;
  last_error: string | null;
  system_prompt: string;
  context: string | null;
  execution_loop: string | null;
  stop_conditions: string | null;
  failure_handling: string | null;
  measurable_outcome: string | null;
};

type Run = {
  id: string;
  status: string;
  started_at: string | null;
  finished_at: string | null;
  error: string | null;
  trace_id: string | null;
  tokens: number | null;
  estimated_cost: number | null;
  tools_used: unknown;
  output: Record<string, unknown> | null;
};

function durationOf(r: Run) {
  if (!r.started_at || !r.finished_at) return "—";
  const ms = new Date(r.finished_at).getTime() - new Date(r.started_at).getTime();
  return `${(ms / 1000).toFixed(1)}s`;
}

/** El modelo a veces devuelve objetos anidados: los aplanamos a texto legible. */
function asText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(asText).filter(Boolean).join(" · ");
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${asText(v)}`)
      .filter(Boolean)
      .join("\n");
  }
  return String(value);
}

const OUTPUT_FIELDS = [
  ["Situación", "situation"],
  ["Cambios", "changes"],
  ["Problemas", "problems"],
  ["Oportunidades", "opportunities"],
  ["Métricas", "metrics"],
  ["Acción propuesta", "proposed_action"],
] as const;

function RunOutput({ output }: { output: Record<string, unknown> }) {
  const blocks = OUTPUT_FIELDS.map(([label, key]) => [label, asText(output[key])] as const).filter(
    ([, text]) => text.length > 0,
  );
  return (
    <div className="mt-3 space-y-2">
      {blocks.length === 0 ? (
        <p className="whitespace-pre-wrap text-xs text-foreground">{asText(output)}</p>
      ) : (
        blocks.map(([label, text]) => (
          <div key={label}>
            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">{text}</p>
          </div>
        ))
      )}
      <details>
        <summary className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground">
          Ver JSON crudo
        </summary>
        <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded bg-muted/40 p-2 text-[11px] leading-relaxed">
          {JSON.stringify(output, null, 2)}
        </pre>
      </details>
    </div>
  );
}

function AgentDetail() {
  const { agentId } = Route.useParams();
  const { data: org } = useOrg();
  const { data: aiStatus } = useAiStatus(org?.id);
  const { data: role } = useMyRole(org?.id);
  const { data: agent, isLoading } = useRowById<AgentRow>("agents", agentId);
  const { data: runs, isLoading: loadingRuns, error: runsError } = useOrgRows<Run>("agent_runs", org?.id, {
    eq: { agent_id: agentId },
    order: "started_at",
    limit: 10,
  });
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const run = useServerFn(runAgentNow);

  async function execute() {
    if (!org?.id || !aiStatus?.configured) return;
    setBusy(true);
    try {
      await run({ data: { agentId, organizationId: org.id } });
      toast.success("Agente ejecutado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error ejecutando el agente");
    } finally {
      setBusy(false);
      await qc.invalidateQueries();
    }
  }

  if (isLoading) return <Empty text="Cargando…" />;
  if (!agent) return <Empty text="Agente no encontrado." />;

  return (
    <>
      <PageHeader
        title={agent.name}
        subtitle={`${agent.code} · ${agent.role}`}
        actions={
          <>
            <Link to="/agents" className="text-sm text-muted-foreground hover:underline">
              Volver
            </Link>
            <Button
              onClick={execute}
              disabled={
                busy ||
                !aiStatus?.configured ||
                !agent.enabled ||
                agent.status === "RUNNING" ||
                !["CEO", "ADMIN", "OPERATOR"].includes(role ?? "")
              }
            >
              {busy ? "Ejecutando…" : "Ejecutar ahora"}
            </Button>
          </>
        }
      />
      <AiStatusNotice organizationId={org?.id} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Estado" action={<StatusBadge status={agent.status} />}>
          <p className="text-sm text-muted-foreground">{agent.objective}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <ModePill mode={agent.execution_mode} />
            <span className="text-[11px] text-muted-foreground">
              Último intento: {fmtDate(runs?.[0]?.started_at ?? agent.last_run_at)}
            </span>
          </div>
          {agent.last_result ? (
            <p className="mt-3 text-sm text-foreground">Resultado guardado: {agent.last_result}</p>
          ) : null}
          {agent.last_error ? (
            <p className="mt-2 text-sm text-destructive">{agent.last_error}</p>
          ) : null}
        </Panel>
        <Panel title="Últimas ejecuciones">
          {loadingRuns ? (
            <Empty text="Cargando ejecuciones…" />
          ) : runsError ? (
            <Empty text="No se pudo cargar el historial de ejecuciones." />
          ) : (runs ?? []).length === 0 ? (
            <Empty text="Sin ejecuciones registradas." />
          ) : (
            <ul className="space-y-3 text-sm">
              {(runs ?? []).map((r) => (
                <li key={r.id} className="rounded-md border border-border/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">{fmtDate(r.started_at)}</span>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    <span>trace {r.trace_id ? r.trace_id.slice(0, 8) : "—"}</span>
                    <span>{r.tokens ?? 0} tokens</span>
                    <span>US$ {(r.estimated_cost ?? 0).toFixed(4)}</span>
                    <span>{durationOf(r)}</span>
                  </div>
                  {r.error ? (
                    <p className="mt-2 text-xs text-destructive">{r.error}</p>
                  ) : r.output ? (
                    <RunOutput output={r.output} />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <div className="mt-4">
        <Panel title="Prompt operativo real">
          <div className="space-y-3 text-sm">
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-muted/40 p-3 text-[11px] leading-relaxed">
              {agent.system_prompt}
            </pre>
            {(
              [
                ["Contexto", agent.context],
                ["Ciclo de ejecución", agent.execution_loop],
                ["Condiciones de parada", agent.stop_conditions],
                ["Manejo de fallos", agent.failure_handling],
                ["Resultado medible", agent.measurable_outcome],
              ] as const
            ).map(([label, value]) =>
              value ? (
                <div key={label}>
                  <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    {label}
                  </p>
                  <p className="text-sm text-foreground">{value}</p>
                </div>
              ) : null,
            )}
          </div>
        </Panel>
      </div>
    </>
  );
}
