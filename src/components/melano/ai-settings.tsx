import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, Panel } from "@/components/melano/shell";
import { StatusBadge } from "@/components/melano/badges";
import { fmtDate } from "@/lib/melano";
import { getAiDiagnostics } from "@/lib/melano.functions";

export function AiSettingsPanel({ organizationId }: { organizationId: string | undefined }) {
  const diagnostics = useServerFn(getAiDiagnostics);
  const { data, error, isPending, isRefetching, refetch } = useQuery({
    queryKey: ["ai-diagnostics", organizationId],
    enabled: Boolean(organizationId),
    queryFn: () => diagnostics({ data: { organizationId: organizationId! } }),
    retry: false,
    staleTime: 30_000,
  });

  return (
    <Panel
      title="Inteligencia artificial"
      className="lg:col-span-2"
      action={
        <Button
          variant="outline"
          size="sm"
          disabled={!organizationId || isRefetching}
          onClick={() => void refetch()}
        >
          <RefreshCw className={isRefetching ? "animate-spin" : undefined} />
          Actualizar estado
        </Button>
      }
    >
      {!organizationId ? (
        <Empty text="Sin una organización autorizada no se puede consultar el estado de IA." />
      ) : isPending ? (
        <Empty text="Comprobando configuración y errores registrados…" />
      ) : error ? (
        <Empty text={`No se pudo cargar el diagnóstico: ${error.message}`} />
      ) : data ? (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <StatusCard
              label="Credenciales"
              value={data.configured ? "Configuradas" : "Bloqueadas"}
              detail={data.reason}
              status={data.configured ? "PENDING" : "BLOCKED"}
            />
            <StatusCard
              label="Servicio"
              value="No verificado"
              detail="No se ejecutó IA para comprobar disponibilidad ni consumir saldo."
              status="PENDING"
            />
            <StatusCard
              label="Saldo"
              value={data.balance.label}
              detail={data.balance.detail}
              status={data.balance.state}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Diagnóstico actualizado: {fmtDate(data.checked_at)}. Las claves nunca se muestran.
          </p>
          <div>
            <h3 className="label-caps mb-2">Últimos errores de ejecución</h3>
            {data.recent_errors.length === 0 ? (
              <Empty text="Sin errores de IA registrados en esta organización." />
            ) : (
              <ul className="space-y-2">
                {data.recent_errors.map((run) => (
                  <li key={run.id} className="rounded-md border border-border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      {run.agent_id && run.agent ? (
                        <Link
                          to="/agents/$agentId"
                          params={{ agentId: run.agent_id }}
                          className="font-medium text-foreground hover:underline"
                        >
                          {run.agent.name} · {run.agent.code}
                        </Link>
                      ) : (
                        <span className="font-medium text-foreground">Agente no disponible</span>
                      )}
                      <span className="text-muted-foreground">{fmtDate(run.started_at)}</span>
                    </div>
                    <p className="mt-2 text-sm text-destructive">{run.error}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      trace_id: {run.trace_id ?? "—"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <Empty text="Seleccioná una organización para consultar el estado de IA." />
      )}
    </Panel>
  );
}

function StatusCard({
  label,
  value,
  detail,
  status,
}: {
  label: string;
  value: string;
  detail: string;
  status: string;
}) {
  return (
    <div className="rounded-md border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="label-caps">{label}</p>
        <StatusBadge status={status} />
      </div>
      <p className="mt-2 text-sm font-medium text-foreground">{value}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{detail}</p>
    </div>
  );
}
