import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/melano/shell";
import { useOrg } from "@/lib/melano";
import { useRealtime } from "@/lib/melano-queries";
import { RevenueCurrent } from "@/components/melano/revenue-current";
import { FinanceCurrent } from "@/components/melano/finance-current";
import { FinancePanel } from "@/components/melano/finance-panel";

export const Route = createFileRoute("/_authenticated/revenue")({
  validateSearch: (search: Record<string, unknown>): { page?: number } => ({
    page: Number.isFinite(Number(search["page"])) ? Math.max(0, Math.floor(Number(search["page"]))) : 0,
  }),
  head: () => ({
    meta: [
      { title: "Cobros y gastos — MELANO INC" },
      { name: "description", content: "Registro manual de cobros, gastos y margen de caja por moneda, sin IA." },
      { property: "og:title", content: "Cobros y gastos — MELANO INC" },
      { property: "og:description", content: "Movimientos persistentes y margen de caja por organización." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: RevenuePage,
});

function RevenuePage() {
  const { data: org } = useOrg();
  const { page = 0 } = Route.useSearch();
  const navigate = Route.useNavigate();
  useRealtime(["clients", "leads"]);
  return (
    <>
      <PageHeader
        title="Cobros y gastos"
        subtitle="Registro manual persistente. Ingresos cobrados, gastos pagados y margen de caja, sin IA."
      />
      <Panel title="Caja del mes actual" className="mb-4">
        <FinanceCurrent organizationId={org?.id} timezone={org?.timezone} />
      </Panel>
      <FinancePanel organizationId={org?.id} timezone={org?.timezone} page={page} onPage={(next) => navigate({ search: { page: next } })} />
      <Panel title="MRR registrado y próximas acciones" className="mt-4">
        <RevenueCurrent organizationId={org?.id} />
      </Panel>
    </>
  );
}
