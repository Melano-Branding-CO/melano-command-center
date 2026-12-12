CREATE TABLE public.financial_entries (
 id uuid PRIMARY KEY,
 organization_id uuid NOT NULL REFERENCES public.organizations(id),
 kind text NOT NULL CHECK (kind IN ('COBRO','GASTO')),
 amount_minor bigint NOT NULL CHECK (amount_minor > 0 AND amount_minor <= 1000000000000),
 currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
 paid_on date NOT NULL,
 description text NOT NULL CHECK (length(btrim(description)) BETWEEN 1 AND 500),
 reference text NOT NULL DEFAULT '' CHECK (length(reference) <= 200),
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 voided_at timestamptz,
 voided_by uuid,
 trace_id uuid NOT NULL DEFAULT gen_random_uuid()
);
CREATE INDEX financial_entries_org_date_idx ON public.financial_entries(organization_id, paid_on DESC, id);
CREATE INDEX financial_entries_created_by_idx ON public.financial_entries(created_by);
GRANT SELECT, INSERT, UPDATE ON public.financial_entries TO authenticated;
GRANT ALL ON public.financial_entries TO service_role;
ALTER TABLE public.financial_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY financial_entries_select ON public.financial_entries FOR SELECT TO authenticated USING (organization_id IN (SELECT organization_id FROM public.organization_members WHERE user_id = (select auth.uid()) AND role IN ('CEO','ADMIN')));
CREATE POLICY financial_entries_insert ON public.financial_entries FOR INSERT TO authenticated WITH CHECK (created_by = (select auth.uid()) AND voided_at IS NULL AND voided_by IS NULL AND organization_id IN (SELECT organization_id FROM public.organization_members WHERE user_id = (select auth.uid()) AND role IN ('CEO','ADMIN')));
CREATE POLICY financial_entries_update ON public.financial_entries FOR UPDATE TO authenticated USING (organization_id IN (SELECT organization_id FROM public.organization_members WHERE user_id = (select auth.uid()) AND role IN ('CEO','ADMIN'))) WITH CHECK (voided_by = (select auth.uid()) AND organization_id IN (SELECT organization_id FROM public.organization_members WHERE user_id = (select auth.uid()) AND role IN ('CEO','ADMIN')));
CREATE FUNCTION public.guard_financial_entry() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF TG_OP = 'INSERT' THEN
  NEW.created_at := now();
  NEW.trace_id := gen_random_uuid();
  IF NEW.voided_at IS NOT NULL OR NEW.voided_by IS NOT NULL THEN RAISE EXCEPTION 'Un movimiento nuevo no puede estar anulado'; END IF;
 ELSE
  IF OLD.voided_at IS NOT NULL OR NEW.voided_by IS NULL OR NEW.voided_at IS NULL THEN RAISE EXCEPTION 'Solo se permite anular un movimiento vigente'; END IF;
  IF (to_jsonb(NEW) - ARRAY['voided_at','voided_by']) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['voided_at','voided_by']) THEN RAISE EXCEPTION 'Los movimientos son inmutables; anulá y registrá uno nuevo'; END IF;
  NEW.voided_at := now();
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_financial_entry BEFORE INSERT OR UPDATE ON public.financial_entries FOR EACH ROW EXECUTE FUNCTION public.guard_financial_entry();
CREATE FUNCTION public.audit_financial_entry() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 INSERT INTO public.activity_logs(organization_id,actor_type,actor_user,action,entity_type,entity_id,detail,trace_id)
 VALUES (NEW.organization_id,'human',CASE WHEN TG_OP = 'INSERT' THEN NEW.created_by ELSE NEW.voided_by END, CASE WHEN TG_OP = 'INSERT' THEN 'finance.recorded' ELSE 'finance.voided' END,'financial_entry',NEW.id,jsonb_build_object('kind',NEW.kind,'amount_minor',NEW.amount_minor,'currency',NEW.currency,'paid_on',NEW.paid_on,'voided_at',NEW.voided_at),NEW.trace_id);
 RETURN NEW;
END $$;
CREATE TRIGGER audit_financial_entry AFTER INSERT OR UPDATE ON public.financial_entries FOR EACH ROW EXECUTE FUNCTION public.audit_financial_entry();
REVOKE ALL ON FUNCTION public.guard_financial_entry(), public.audit_financial_entry() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.guard_financial_entry(), public.audit_financial_entry() TO service_role;