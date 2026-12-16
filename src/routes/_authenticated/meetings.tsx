import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, Empty } from "@/components/melano/shell";
import { StatusBadge } from "@/components/melano/badges";
import { fmtDate, useOrg, useMyRole } from "@/lib/melano";
import { useOrgRows } from "@/lib/melano-queries";
import { retryMelaniaMeetingReceipt } from "@/lib/melano.functions";

export const Route = createFileRoute("/_authenticated/meetings")({
  head: () => ({
    meta: [
      { title: "Meetings — MELANO INC" },
      { name: "description", content: "Reuniones ejecutivas de las 06:00 con brief consolidado por MELANIA." },
      { property: "og:title", content: "Meetings — MELANO INC" },
      { property: "og:description", content: "Historial del comité ejecutivo autónomo." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MeetingsPage,
});

type Meeting = {
  id: string;
  status: string;
  started_at: string | null;
  finished_at: string | null;
  summary: string | null;
};

function MeetingsPage() {
  const { data: org } = useOrg();
  const { data: role } = useMyRole(org?.id);
  const retryReceipt = useServerFn(retryMelaniaMeetingReceipt);
  const [busy, setBusy] = useState<string | null>(null);
  const { data: meetings, isLoading } = useOrgRows<Meeting>("executive_meetings", org?.id, {
    order: "started_at",
  });

  return (
    <>
      <PageHeader title="Meetings" subtitle="Comité ejecutivo diario 06:00 (America/Argentina/Buenos_Aires)." />
      {isLoading ? (
        <Empty text="Cargando…" />
      ) : (meetings ?? []).length === 0 ? (
        <Empty text="Sin reuniones registradas todavía." />
      ) : (
        <div className="grid gap-4">
          {(meetings ?? []).map((m) => (
            <Panel key={m.id} title={fmtDate(m.started_at)} action={<StatusBadge status={m.status} />}>
              <p className="whitespace-pre-line text-sm text-muted-foreground">{m.summary ?? "—"}</p>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Finalizada: {fmtDate(m.finished_at)}
              </p>
              {org && (role === "CEO" || role === "ADMIN") && m.status === "COMPLETED" && (
                <Button size="sm" variant="outline" disabled={busy !== null} onClick={async () => {
                  setBusy(m.id);
                  try {
                    const receipt = await retryReceipt({ data: { organizationId: org.id, meetingId: m.id } });
                    if (receipt.state === "confirmed" && receipt.audit_logged)
                      toast.success(`n8n confirmado · ejecución ${receipt.execution_id}`);
                    else if (receipt.state === "confirmed") toast.warning("Acuse confirmado; falta reparar el log.");
                    else if (receipt.state === "busy") toast.info("Confirmación en curso; reintentá más tarde.");
                    else if (receipt.state === "pending") toast.warning("n8n sin confirmar; la reunión no se repitió.");
                    else toast.info("No hay confirmación recuperable para esta reunión.");
                  } catch {
                    toast.error("No se pudo recuperar el acuse n8n. La reunión no se repitió.");
                  } finally { setBusy(null); }
                }}>Recuperar confirmación n8n</Button>
              )}
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}
