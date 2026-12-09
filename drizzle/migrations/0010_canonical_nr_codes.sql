CREATE OR REPLACE FUNCTION public.f_canonical_sst_nr_code()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public','pg_temp' AS $$
DECLARE v_code text;
BEGIN
  IF NEW.document_type_id IS NOT NULL THEN
    SELECT upper(code) INTO v_code FROM public.document_types WHERE id = NEW.document_type_id;
    IF v_code IS NOT NULL THEN
      NEW.nr_code := v_code;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- Name sorts before trg_chain_* / trg_validate_* so it runs first.
CREATE TRIGGER trg_a_canonical_sst_nr_code
BEFORE INSERT OR UPDATE OF document_type_id, nr_code ON public.worker_sst_qualifications
FOR EACH ROW EXECUTE FUNCTION public.f_canonical_sst_nr_code();

UPDATE public.worker_sst_qualifications q
   SET nr_code = upper(dt.code)
  FROM public.document_types dt
 WHERE dt.id = q.document_type_id
   AND q.nr_code IS DISTINCT FROM upper(dt.code);