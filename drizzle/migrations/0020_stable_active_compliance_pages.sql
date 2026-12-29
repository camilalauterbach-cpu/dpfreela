DO $migration$
DECLARE body text;
BEGIN
 body := pg_get_functiondef('public.list_link_compliance(text,text,uuid,text,integer,integer)'::regprocedure);
 body := replace(body, 'ORDER BY w.full_name NULLS LAST', 'ORDER BY w.full_name NULLS LAST, el.id');
 EXECUTE body;
END;
$migration$;