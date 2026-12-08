CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
     AND (auth.uid() IS NULL OR _user_id = auth.uid()
          OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin','manager')))
$function$;

CREATE OR REPLACE FUNCTION public.has_any_role(_user_id uuid, _roles app_role[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = ANY(_roles))
     AND (auth.uid() IS NULL OR _user_id = auth.uid()
          OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin','manager')))
$function$;

DO $do$
DECLARE r record; v_def text; v_src text; v_new text;
BEGIN
  FOR r IN SELECT p.oid, p.proname, p.prosrc FROM pg_proc p WHERE p.pronamespace='public'::regnamespace
    AND p.proname IN ('resolve_worker_operational_contexts','resolve_effective_document_requirements')
  LOOP
    v_def := pg_get_functiondef(r.oid);
    v_src := regexp_replace(r.prosrc, ';\s*$', '');
    v_new := E'\n  SELECT * FROM (' || v_src || E'\n  ) _guarded\n  WHERE public.has_any_role(auth.uid(), ARRAY[''admin'',''manager'',''operator'',''viewer'']::public.app_role[])\n';
    v_def := replace(v_def, r.prosrc, v_new);
    EXECUTE v_def;
  END LOOP;

  FOR r IN SELECT p.oid, p.proname FROM pg_proc p WHERE p.pronamespace='public'::regnamespace
    AND p.proname IN ('record_compliance_transitions','reevaluate_job_role_links','reevaluate_worker_links')
  LOOP
    v_def := pg_get_functiondef(r.oid);
    v_def := replace(v_def, E'ARRAY[''admin'',''manager'',''operator'',''viewer'']::app_role[]) THEN\n    RAISE EXCEPTION ''forbidden''', E'ARRAY[''admin'',''manager'',''operator'']::app_role[]) THEN\n    RAISE EXCEPTION ''forbidden''');
    IF position('''viewer''' in v_def) > 0 AND r.proname <> 'record_compliance_transitions' THEN
      RAISE NOTICE 'viewer still referenced in %', r.proname;
    END IF;
    EXECUTE v_def;
  END LOOP;

  SELECT p.oid INTO r FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='log_compliance_evaluation';
  v_def := pg_get_functiondef(r.oid);
  v_def := replace(v_def, E'IF auth.uid() IS NULL THEN RETURN; END IF;', E'IF auth.uid() IS NULL THEN RETURN; END IF;\n  IF NOT public.has_any_role(auth.uid(), ARRAY[''admin'',''manager'',''operator'']::public.app_role[]) THEN RETURN; END IF;\n  IF NOT EXISTS (SELECT 1 FROM public.employment_links WHERE id = p_link_id) THEN RETURN; END IF;');
  EXECUTE v_def;
END $do$;

CREATE OR REPLACE FUNCTION public.trg_payroll_items_operator_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $f$
DECLARE v_batch_status text;
BEGIN
  IF auth.uid() IS NULL OR public.has_any_role(auth.uid(), ARRAY['admin','manager']::public.app_role[]) THEN
    RETURN NEW;
  END IF;
  SELECT status INTO v_batch_status FROM public.payroll_batches WHERE id = NEW.batch_id;
  IF v_batch_status IS DISTINCT FROM 'draft' THEN
    RAISE EXCEPTION 'payroll_batch_not_draft' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.batch_id IS DISTINCT FROM NEW.batch_id THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF NEW.status IS DISTINCT FROM 'pending' AND (TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status) THEN
    RAISE EXCEPTION 'only_admin_or_manager_can_set_payment_status' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $f$;
REVOKE EXECUTE ON FUNCTION public.trg_payroll_items_operator_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS payroll_items_operator_guard ON public.payroll_batch_items;
CREATE TRIGGER payroll_items_operator_guard BEFORE INSERT OR UPDATE ON public.payroll_batch_items
  FOR EACH ROW EXECUTE FUNCTION public.trg_payroll_items_operator_guard();