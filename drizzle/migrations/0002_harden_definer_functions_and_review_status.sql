DO $do$
DECLARE r record; v_def text; v_guard text;
BEGIN
  FOR r IN SELECT p.oid, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname IN ('evaluate_worker_registration_completion','list_link_compliance','f_resolve_or_create_allocation_employment_link','evaluate_link_compliance')
  LOOP
    v_def := pg_get_functiondef(r.oid);
    IF r.proname = 'f_resolve_or_create_allocation_employment_link' THEN
      v_guard := E'\nBEGIN\n  IF auth.uid() IS NOT NULL AND NOT public.has_any_role(auth.uid(), ARRAY[''admin'',''manager'',''operator'']::public.app_role[]) THEN\n    RAISE EXCEPTION ''forbidden'' USING ERRCODE = ''42501'';\n  END IF;\n';
    ELSIF r.proname = 'evaluate_link_compliance' THEN
      v_guard := E'\nBEGIN\n  IF auth.uid() IS NOT NULL AND NOT public.has_any_role(auth.uid(), ARRAY[''admin'',''manager'',''operator'',''viewer'']::public.app_role[]) THEN\n    RAISE EXCEPTION ''forbidden'' USING ERRCODE = ''42501'';\n  END IF;\n  IF auth.uid() IS NOT NULL AND NOT public.has_any_role(auth.uid(), ARRAY[''admin'',''manager'']::public.app_role[]) AND EXISTS (SELECT 1 FROM public.employment_links el0 LEFT JOIN public.workers w0 ON w0.id = el0.worker_id WHERE el0.id = p_link_id AND (el0.deleted_at IS NOT NULL OR w0.deleted_at IS NOT NULL)) THEN\n    RETURN jsonb_build_object(''link_id'', p_link_id, ''overall'', ''unavailable'', ''documents'', ''[]''::jsonb);\n  END IF;\n';
    ELSE
      v_guard := E'\nBEGIN\n  IF auth.uid() IS NOT NULL AND NOT public.has_any_role(auth.uid(), ARRAY[''admin'',''manager'',''operator'',''viewer'']::public.app_role[]) THEN\n    RAISE EXCEPTION ''forbidden'' USING ERRCODE = ''42501'';\n  END IF;\n';
    END IF;
    v_def := regexp_replace(v_def, E'\nBEGIN\n', v_guard);
    EXECUTE v_def;
  END LOOP;
END $do$;

CREATE OR REPLACE FUNCTION public.document_type_scope_gate_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $f$
DECLARE v jsonb;
BEGIN
  IF NOT public.has_any_role(auth.uid(), ARRAY['admin','manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT jsonb_build_object(
    'total', COUNT(*),
    'resolved', COUNT(*) FILTER (WHERE resolved_scope IS NOT NULL),
    'pending', COUNT(*) FILTER (WHERE resolved_scope IS NULL),
    'ready_for_step_2', COUNT(*) FILTER (WHERE resolved_scope IS NULL) = 0
  ) INTO v FROM public.document_type_scope_backfill_unmatched;
  RETURN v;
END $f$;

REVOKE EXECUTE ON FUNCTION public.f_job_roles_hygiene_baseline() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.f_job_roles_hygiene_data_fingerprint() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.f_job_roles_hygiene_baseline() TO service_role;
GRANT EXECUTE ON FUNCTION public.f_job_roles_hygiene_data_fingerprint() TO service_role;

CREATE OR REPLACE FUNCTION public.trg_worker_documents_review_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $f$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('approved','rejected')
     AND auth.uid() IS NOT NULL
     AND NOT public.has_any_role(auth.uid(), ARRAY['admin','manager']::public.app_role[]) THEN
    RAISE EXCEPTION 'only_admin_or_manager_can_review' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $f$;
REVOKE EXECUTE ON FUNCTION public.trg_worker_documents_review_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS worker_documents_review_guard ON public.worker_documents;
CREATE TRIGGER worker_documents_review_guard BEFORE UPDATE ON public.worker_documents
  FOR EACH ROW EXECUTE FUNCTION public.trg_worker_documents_review_guard();

DROP POLICY IF EXISTS worker_document_storage_cleanup_jobs_update ON public.worker_document_storage_cleanup_jobs;
CREATE POLICY worker_document_storage_cleanup_jobs_update ON public.worker_document_storage_cleanup_jobs
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));