DO $mig$
DECLARE
  v_name text;
  v_def text;
  v_new text;
BEGIN
  FOREACH v_name IN ARRAY ARRAY['hard_delete_sst_chain','claim_due_storage_cleanup_jobs','peek_due_storage_cleanup_jobs','mark_storage_cleanup_job_status'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO STRICT v_def
      FROM pg_proc p
     WHERE p.pronamespace = 'public'::regnamespace AND p.proname = v_name;
    v_new := regexp_replace(v_def, '\s+OR public\.has_role\(v_uid,''operator''::public\.app_role\)', '', 'g');
    IF v_new = v_def OR position('operator' in v_new) > 0 OR position('''manager''::public.app_role' in v_new) = 0 THEN
      RAISE EXCEPTION 'unexpected role check in %', v_name;
    END IF;
    EXECUTE v_new;
  END LOOP;
END
$mig$;

REVOKE ALL ON FUNCTION public.hard_delete_sst_chain(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_due_storage_cleanup_jobs(integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.peek_due_storage_cleanup_jobs(integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_storage_cleanup_job_status(uuid, text, text) FROM PUBLIC, anon;

-- A fila só muda pelas funções protegidas; nenhum papel de aplicação edita linhas diretamente.
DROP POLICY IF EXISTS worker_document_storage_cleanup_jobs_update ON public.worker_document_storage_cleanup_jobs;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.worker_document_storage_cleanup_jobs FROM authenticated, anon;

DROP POLICY IF EXISTS worker_document_storage_cleanup_jobs_select ON public.worker_document_storage_cleanup_jobs;
CREATE POLICY worker_document_storage_cleanup_jobs_select ON public.worker_document_storage_cleanup_jobs
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role));

ALTER TABLE public.worker_document_storage_cleanup_jobs
  ADD CONSTRAINT worker_document_storage_cleanup_jobs_bucket_chk CHECK (bucket = 'worker-documents');

CREATE OR REPLACE FUNCTION public.tg_storage_cleanup_job_target_immutable()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $fn$
BEGIN
  IF NEW.bucket IS DISTINCT FROM OLD.bucket OR NEW.path IS DISTINCT FROM OLD.path THEN
    RAISE EXCEPTION 'cleanup_job_target_immutable' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.tg_storage_cleanup_job_target_immutable() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_storage_cleanup_job_target_immutable
  BEFORE UPDATE ON public.worker_document_storage_cleanup_jobs
  FOR EACH ROW EXECUTE FUNCTION public.tg_storage_cleanup_job_target_immutable();