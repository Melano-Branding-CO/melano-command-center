import { Link } from "@tanstack/react-router";
import { useMyRole, todayKey } from "@/lib/melano";
import { useFinanceTotals } from "@/lib/finance-queries";
import { Empty } from "./shell";

export function money(value: number, currency: string) {
  return `${value.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

export function FinanceCurrent({ organizationId, timezone }: { organizationId: string | undefined; timezone: string | undefined }) {
  const { data: role, isLoading: loadingRole } = useMyRole(organizationId);
  const canRead = role === "CEO" || role === "ADMIN";
  const month = todayKey(timezone).slice(0, 7);
  const { data, isLoading, error, refetch } = useFinanceTotals(organizationId, month, canRead);
  if (!organizationId || loadingRole) return <Empty text="Cargando acceso financiero…" />;
  if (!canRead) return <Empty text="Cobros y gastos: acceso reservado a CEO y ADMIN." />;
  return <div className="space-y-3 text-sm">
    <p className="text-xs text-muted-foreground">Caja registrada · {month} · Fecha de cobro o pago</p>
    {isLoading ? <Empty text="Cargando cobros y gastos…" /> : error ? <div role="alert"><p>No se pudieron consultar las finanzas: {error.message}</p><button type="button" className="underline" onClick={() => refetch()}>Reintentar finanzas</button></div>
      : !data?.length ? <Empty text="SIN DATOS: todavía no hay cobros ni gastos vigentes registrados este mes." />
      : data.map((row) => <dl key={row.currency} className="grid grid-cols-2 gap-2 rounded-md border border-border p-3">
        <dt>Ingresos cobrados · {row.currency}</dt><dd className="text-right font-medium">{money(row.income, row.currency)}</dd>
        <dt>Gastos pagados · {row.currency}</dt><dd className="text-right font-medium">{money(row.expenses, row.currency)}</dd>
        <dt>Resultado de caja · {row.currency}</dt><dd className="text-right font-medium">{money(row.net, row.currency)}</dd>
        <dt>Margen de caja · {row.currency}</dt><dd className="text-right font-medium">{row.marginPercent === null ? "No calculable sin cobros" : `${row.marginPercent.toLocaleString("es-AR", { maximumFractionDigits: 2 })} %`}</dd>
      </dl>)}
    <p className="text-xs text-muted-foreground">Solo movimientos manuales vigentes. Resultado = cobros − gastos; margen = resultado / cobros. No mezcla monedas ni equivale a rentabilidad contable. Sin IA; actualización cada 30 segundos.</p>
    <Link to="/revenue" className="underline">Registrar y revisar cobros y gastos</Link>
  </div>;
}
