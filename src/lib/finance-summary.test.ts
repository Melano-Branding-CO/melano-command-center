import { test } from "node:test";
import assert from "node:assert/strict";
import { assertFinanceRole, financialMargin, toMinor, financialInput } from "./finance-summary";

test("importe manual conserva los centavos sin redondeo flotante", () => {
  assert.equal(toMinor("123.45"), 12345);
  assert.equal(toMinor("0.29"), 29);
  for (const value of ["0", "-1", "1.001", "NaN", "10000000001"]) assert.throws(() => toMinor(value));
});
test("margen de caja es cobros menos gastos y porcentaje sobre cobros", () => {
  assert.deepEqual(financialMargin(100000, 25000), { income: 1000, expenses: 250, net: 750, marginPercent: 75 });
});
test("sin cobros el margen porcentual no está definido", () => {
  assert.deepEqual(financialMargin(0, 25000), { income: 0, expenses: 250, net: -250, marginPercent: null });
});
test("gastos mayores que cobros generan margen negativo", () => {
  assert.equal(financialMargin(10000, 15000).marginPercent, -50);
});
test("finanzas se restringen a CEO y ADMIN", () => {
  for (const role of ["CEO", "ADMIN"]) assert.doesNotThrow(() => assertFinanceRole(role));
  for (const role of ["OPERATOR", "VIEWER", "AGENT", null]) assert.throws(() => assertFinanceRole(role));
});
test("rechaza fechas inexistentes al registrar un movimiento", () => {
  assert.throws(() => financialInput.parse({ id: "11111111-1111-4111-8111-111111111111", organizationId: "11111111-1111-4111-8111-111111111111", kind: "COBRO", amount: "1", currency: "ARS", paidOn: "2026-02-30", description: "Cobro", reference: "" }));
});
