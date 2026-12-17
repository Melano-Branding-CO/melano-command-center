CREATE FUNCTION public.financial_month_totals(p_organization_id uuid, p_month date) RETURNS TABLE(currency text, income_minor numeric, expense_minor numeric, entry_count bigint) LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
 SELECT f.currency, COALESCE(sum(f.amount_minor) FILTER (WHERE f.kind = 'COBRO'),0), COALESCE(sum(f.amount_minor) FILTER (WHERE f.kind = 'GASTO'),0), count(*)
 FROM public.financial_entries f WHERE f.organization_id = p_organization_id AND f.voided_at IS NULL AND f.paid_on >= date_trunc('month',p_month)::date AND f.paid_on < (date_trunc('month',p_month) + interval '1 month')::date GROUP BY f.currency ORDER BY f.currency
$$;
REVOKE ALL ON FUNCTION public.financial_month_totals(uuid,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.financial_month_totals(uuid,date) TO authenticated,service_role;