DO $migration$
DECLARE body text;
BEGIN
 body := pg_get_functiondef('public.list_link_compliance(text,text,uuid,text,integer,integer)'::regprocedure);
 body := replace(body, 'IF auth.uid() IS NOT NULL AND NOT', 'IF auth.uid() IS NULL OR NOT');
 body := replace(body, 'WHERE el.deleted_at IS NULL', 'WHERE el.deleted_at IS NULL AND w.deleted_at IS NULL AND EXISTS (SELECT 1 FROM public.link_group_workers a JOIN public.link_groups g ON g.id = a.link_group_id WHERE a.employment_link_id = el.id AND a.worker_id = el.worker_id AND a.deleted_at IS NULL AND g.deleted_at IS NULL AND g.status = ''active'')');
 EXECUTE body;
 body := pg_get_functiondef('public.document_compliance_summary(integer)'::regprocedure);
 body := replace(body, 'WHERE el.deleted_at IS NULL AND el.job_role_id IS NOT NULL', 'WHERE el.deleted_at IS NULL AND el.job_role_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.workers w WHERE w.id = el.worker_id AND w.deleted_at IS NULL) AND EXISTS (SELECT 1 FROM public.link_group_workers a JOIN public.link_groups g ON g.id = a.link_group_id WHERE a.employment_link_id = el.id AND a.worker_id = el.worker_id AND a.deleted_at IS NULL AND g.deleted_at IS NULL AND g.status = ''active'')');
 EXECUTE body;
END;
$migration$;
REVOKE ALL ON FUNCTION public.list_link_compliance(text,text,uuid,text,integer,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_link_compliance(text,text,uuid,text,integer,integer) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.document_compliance_summary(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.document_compliance_summary(integer) TO authenticated, service_role;