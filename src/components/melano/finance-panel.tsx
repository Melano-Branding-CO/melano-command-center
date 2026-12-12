import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from "@/components/ui/alert-dialog";
import { recordFinancialEntry, voidFinancialEntry } from "@/lib/finance.functions";
import { useFinanceEntries } from "@/lib/finance-queries";
import { todayKey, useMyRole } from "@/lib/melano";
import { Panel, Empty } from "./shell";
import { money } from "./finance-current";

export function FinancePanel({ organizationId, timezone, page, onPage }: { organizationId: string | undefined; timezone: string | undefined; page: number; onPage: (page: number) => void }) {
  const { data: role, isLoading: loadingRole } = useMyRole(organizationId);
  const canWrite = role === "CEO" || role === "ADMIN";
  const save = useServerFn(recordFinancialEntry);
  const voidEntry = useServerFn(voidFinancialEntry);
  const cache = useQueryClient();
  const id = useRef<string | null>(null);
  const [kind, setKind] = useState<"COBRO" | "GASTO">("COBRO");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("ARS");
  const [paidOn, setPaidOn] = useState(todayKey(timezone));
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState("");
  const [voidId, setVoidId] = useState<string | null>(null);
  const entries = useFinanceEntries(organizationId, page, canWrite);
  const refresh = () => cache.invalidateQueries({ queryKey: ["financial_entries", organizationId] });
  const mutation = useMutation({ mutationFn: save, onSuccess: async (row) => {
    id.current = null; setAmount(""); setDescription(""); setReference("");
    await refresh(); toast.success(`Movimiento guardado · trace ${row.trace_id.slice(0, 8)}`);
  }, onError: (e) => toast.error(e.message) });
  const annul = useMutation({ mutationFn: voidEntry, onSuccess: async (row) => {
    setVoidId(null); await refresh(); toast.success(`Movimiento anulado · trace ${row.trace_id.slice(0, 8)}`);
  }, onError: (e) => toast.error(e.message) });
  if (!organizationId || loadingRole) return <Empty text="Cargando permisos financieros…" />;
  if (!canWrite) return <Empty text="Solo CEO o ADMIN pueden registrar y consultar movimientos financieros." />;
  return <div className="space-y-4">
    <Panel title="Registrar movimiento real">
      <p className="mb-4 text-xs text-muted-foreground">Registrá únicamente dinero ya recibido o pagado. Esto no realiza transferencias, no emite facturas ni conecta un banco.</p>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
        event.preventDefault(); id.current ??= crypto.randomUUID();
        mutation.mutate({ data: { id: id.current, organizationId, kind, amount, currency, paidOn, description, reference } });
      }}>
        <label className="text-sm">Tipo de movimiento<select className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2" value={kind} onChange={(e) => setKind(e.target.value as "COBRO" | "GASTO")} disabled={mutation.isPending}><option value="COBRO">Cobro recibido</option><option value="GASTO">Gasto pagado</option></select></label>
        <label className="text-sm">Importe<Input type="number" min="0.01" max="10000000000" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} disabled={mutation.isPending} /></label>
        <label className="text-sm">Moneda del movimiento<Input required minLength={3} maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} disabled={mutation.isPending} /></label>
        <label className="text-sm">Fecha de cobro o pago<Input type="date" required value={paidOn} onChange={(e) => setPaidOn(e.target.value)} disabled={mutation.isPending} /></label>
        <label className="text-sm sm:col-span-2">Concepto<Input required maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} disabled={mutation.isPending} /></label>
        <label className="text-sm sm:col-span-2">Referencia o comprobante (opcional)<Input maxLength={200} value={reference} onChange={(e) => setReference(e.target.value)} disabled={mutation.isPending} /></label>
        <div className="sm:col-span-2"><Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Guardando movimiento…" : "Guardar movimiento"}</Button></div>
        {mutation.error ? <p role="alert" className="text-sm text-destructive sm:col-span-2">{mutation.error.message}</p> : null}
      </form>
    </Panel>
    <Panel title="Historial de cobros y gastos">
      {entries.isLoading ? <Empty text="Cargando movimientos…" /> : entries.error ? <div role="alert"><p>{entries.error.message}</p><Button variant="outline" onClick={() => entries.refetch()}>Reintentar historial</Button></div> : !entries.data?.rows.length ? <Empty text="Sin movimientos registrados." /> : <>
        <ul className="space-y-3">{entries.data.rows.map((row) => <li key={row.id} className="rounded-md border border-border p-3 text-sm" data-testid={`financial-${row.id}`}>
          <div className="flex flex-wrap justify-between gap-2"><strong>{row.kind === "COBRO" ? "Cobro recibido" : "Gasto pagado"} · {money(row.amount_minor / 100, row.currency)}</strong><span>{row.paid_on}</span></div>
          <p className="mt-1 break-words">{row.description}</p>{row.reference ? <p className="text-muted-foreground break-words">Referencia: {row.reference}</p> : null}
          <p className="mt-1 text-xs text-muted-foreground break-all">Trace: {row.trace_id}</p>
          {row.voided_at ? <p className="mt-2 text-xs text-muted-foreground">Anulado · excluido de los totales</p> : <Button className="mt-2" size="sm" variant="outline" disabled={annul.isPending} onClick={() => setVoidId(row.id)}>Anular movimiento</Button>}
        </li>)}</ul>
        <div className="mt-4 flex flex-wrap items-center gap-3"><Button variant="outline" disabled={page === 0} onClick={() => onPage(page - 1)}>Página anterior</Button><span className="text-xs">Página {page + 1} · {entries.data.count} movimientos</span><Button variant="outline" disabled={(page + 1) * 25 >= entries.data.count} onClick={() => onPage(page + 1)}>Página siguiente</Button></div>
      </>}
    </Panel>
    <AlertDialog open={!!voidId} onOpenChange={(open) => { if (!open && !annul.isPending) setVoidId(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>¿Anular este movimiento?</AlertDialogTitle><AlertDialogDescription>Se conservará en el historial, pero dejará de sumar a ingresos, gastos y margen. Para corregirlo, registrá un movimiento nuevo.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={annul.isPending}>Cancelar</AlertDialogCancel><AlertDialogAction disabled={annul.isPending} onClick={(event) => { event.preventDefault(); if (voidId) annul.mutate({ data: { organizationId, id: voidId } }); }}>{annul.isPending ? "Anulando…" : "Confirmar anulación"}</AlertDialogAction></AlertDialogFooter>{annul.error ? <p role="alert" className="text-sm text-destructive">{annul.error.message}</p> : null}</AlertDialogContent></AlertDialog>
  </div>;
}
