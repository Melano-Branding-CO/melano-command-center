import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { financialMargin } from "./finance-summary";

export function useFinanceTotals(organizationId: string | undefined, month: string, enabled: boolean) {
  return useQuery({ queryKey: ["financial_entries", organizationId, "totals", month],
    enabled: !!organizationId && enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("financial_month_totals", { p_organization_id: organizationId!, p_month: `${month}-01` });
      if (error) throw error;
      return (data ?? []).map((row) => ({ currency: row.currency, count: Number(row.entry_count),
        ...financialMargin(Number(row.income_minor), Number(row.expense_minor)) }));
    }, refetchInterval: 30_000,
  });
}

export function useFinanceEntries(organizationId: string | undefined, page: number, enabled: boolean) {
  return useQuery({ queryKey: ["financial_entries", organizationId, "list", page],
    enabled: !!organizationId && enabled,
    queryFn: async () => {
      const { data, error, count } = await supabase.from("financial_entries").select("*", { count: "exact" })
        .eq("organization_id", organizationId!).order("paid_on", { ascending: false }).order("id")
        .range(page * 25, page * 25 + 24);
      if (error) throw error;
      return { rows: data ?? [], count: count ?? 0 };
    }, refetchInterval: 30_000,
  });
}
