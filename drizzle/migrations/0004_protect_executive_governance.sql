ALTER POLICY approvals_update ON public.approvals TO authenticated USING (app_private.can_admin(organization_id)) WITH CHECK (app_private.can_admin(organization_id));
ALTER POLICY agents_insert ON public.agents TO authenticated WITH CHECK (app_private.can_admin(organization_id));

CREATE OR REPLACE FUNCTION app_private.guard_executive_configuration() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE protected_change boolean := false;
BEGIN
  IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'DENIED: no se puede trasladar la configuración entre organizaciones' USING ERRCODE = '42501';
  END IF;
  IF TG_TABLE_NAME = 'agents' THEN
    IF TG_OP = 'INSERT' THEN protected_change := true;
    ELSE
      protected_change := (to_jsonb(NEW) - ARRAY['enabled','status','last_run_at','next_run_at','last_result','last_error','confidence','updated_at'])
        IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['enabled','status','last_run_at','next_run_at','last_result','last_error','confidence','updated_at']);
    END IF;
  ELSIF TG_TABLE_NAME = 'automation_rules' THEN
    IF TG_OP = 'INSERT' THEN
      protected_change := NEW.n8n_workflow IS NOT NULL OR NEW.n8n_webhook_url IS NOT NULL;
    ELSE
      protected_change := NEW.n8n_workflow IS DISTINCT FROM OLD.n8n_workflow OR NEW.n8n_webhook_url IS DISTINCT FROM OLD.n8n_webhook_url;
    END IF;
  END IF;
  IF protected_change AND NOT coalesce(app_private.can_admin(NEW.organization_id), false) THEN
    RAISE EXCEPTION 'DENIED: sólo CEO o ADMIN pueden cambiar la configuración ejecutiva' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION app_private.guard_executive_configuration() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_agent_configuration BEFORE INSERT OR UPDATE ON public.agents FOR EACH ROW EXECUTE FUNCTION app_private.guard_executive_configuration();
CREATE TRIGGER guard_automation_destination BEFORE INSERT OR UPDATE ON public.automation_rules FOR EACH ROW EXECUTE FUNCTION app_private.guard_executive_configuration();

CREATE OR REPLACE FUNCTION app_private.guard_approval_authority() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public, pg_temp AS $$
DECLARE protected_change boolean := false;
BEGIN
  IF auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'DENIED: no se puede trasladar una aprobación entre organizaciones' USING ERRCODE = '42501';
  END IF;
  IF TG_TABLE_NAME = 'approvals' THEN
    protected_change := NEW.status <> 'PENDING' OR NEW.decided_by IS NOT NULL OR NEW.decided_at IS NOT NULL OR NEW.decision_note IS NOT NULL;
    IF TG_OP = 'UPDATE' THEN protected_change := true; END IF;
  ELSIF TG_TABLE_NAME = 'decisions' THEN
    IF TG_OP = 'INSERT' THEN
      protected_change := NEW.status IN ('APPROVED','REJECTED') OR NEW.approved_by IS NOT NULL OR NEW.approved_at IS NOT NULL;
    ELSE
      protected_change := NEW.approved_by IS DISTINCT FROM OLD.approved_by OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
        OR (NEW.status IS DISTINCT FROM OLD.status AND (NEW.status IN ('APPROVED','REJECTED') OR OLD.status IN ('PROPOSED','REJECTED') AND NEW.status IN ('EXECUTING','COMPLETED')));
    END IF;
  END IF;
  IF protected_change AND NOT coalesce(app_private.can_admin(NEW.organization_id), false) THEN
    RAISE EXCEPTION 'DENIED: sólo CEO o ADMIN pueden decidir aprobaciones' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION app_private.guard_approval_authority() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_approval_authority BEFORE INSERT OR UPDATE ON public.approvals FOR EACH ROW EXECUTE FUNCTION app_private.guard_approval_authority();
CREATE TRIGGER guard_decision_authority BEFORE INSERT OR UPDATE ON public.decisions FOR EACH ROW EXECUTE FUNCTION app_private.guard_approval_authority();