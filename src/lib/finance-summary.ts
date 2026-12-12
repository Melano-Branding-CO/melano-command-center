import { z } from "zod";

export const financialInput = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  kind: z.enum(["COBRO", "GASTO"]),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/, "Ingresá un importe positivo con hasta dos decimales"),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Usá una moneda de tres letras"),
  paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => {
    const date = new Date(`${v}T12:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === v;
  }, "Fecha inválida"),
  description: z.string().trim().min(1).max(500),
  reference: z.string().trim().max(200),
}).transform((value) => ({ ...value, amountMinor: toMinor(value.amount) }));

export function toMinor(amount: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(amount)) throw new Error("Importe inválido");
  const [whole = "0", decimals = ""] = amount.split(".");
  const minor = Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor <= 0 || minor > 1_000_000_000_000)
    throw new Error("Importe fuera del rango permitido");
  return minor;
}

export function financialMargin(incomeMinor: number, expenseMinor: number) {
  if (![incomeMinor, expenseMinor].every((n) => Number.isSafeInteger(n) && n >= 0))
    throw new Error("Totales financieros fuera del rango seguro");
  const netMinor = incomeMinor - expenseMinor;
  return { income: incomeMinor / 100, expenses: expenseMinor / 100, net: netMinor / 100,
    marginPercent: incomeMinor > 0 ? (netMinor / incomeMinor) * 100 : null };
}

export function assertFinanceRole(role: string | null | undefined) {
  if (!role || !["CEO", "ADMIN"].includes(role)) throw new Error("Solo CEO o ADMIN pueden acceder a las finanzas de esta organización");
}
