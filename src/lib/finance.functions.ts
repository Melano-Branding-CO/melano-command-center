import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { financialInput, assertFinanceRole } from "./finance-summary";
import { checked } from "./operational-guards";

export const recordFinancialEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => financialInput.parse(input))
  .handler(async ({ data, context }) => {
    const { data: member } = await checked(context.supabase.from("organization_members").select("role")
      .eq("organization_id", data.organizationId).eq("user_id", context.userId).maybeSingle());
    assertFinanceRole(member?.role);
    const { data: row } = await checked(context.supabase.from("financial_entries").insert({
      id: data.id, organization_id: data.organizationId, kind: data.kind, amount_minor: data.amountMinor,
      currency: data.currency, paid_on: data.paidOn, description: data.description, reference: data.reference,
      created_by: context.userId,
    }).select("id,trace_id").single());
    return row!;
  });

export const voidFinancialEntry = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ organizationId: z.string().uuid(), id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: member } = await checked(context.supabase.from("organization_members").select("role")
      .eq("organization_id", data.organizationId).eq("user_id", context.userId).maybeSingle());
    assertFinanceRole(member?.role);
    const { data: row } = await checked(context.supabase.from("financial_entries").update({
      voided_at: new Date().toISOString(), voided_by: context.userId,
    }).eq("id", data.id).eq("organization_id", data.organizationId).is("voided_at", null).select("id,trace_id").single());
    return row!;
  });
