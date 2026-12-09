ALTER TABLE public.workers ADD COLUMN IF NOT EXISTS cnpj_declared boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.workers.cnpj_declared IS 'Explicit CNPJ declaration collected; false means unknown, not a declaration of no CNPJ.';
UPDATE public.workers w SET cnpj_declared=true WHERE nullif(trim(w.cnpj),'') IS NOT NULL OR EXISTS (SELECT 1 FROM public.worker_registration_submissions s WHERE s.worker_id=w.id AND s.status='approved' AND s.data->>'has_cnpj' IN ('Sim','Não'));
CREATE OR REPLACE FUNCTION public.record_worker_cnpj_declaration() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF nullif(trim(NEW.cnpj),'') IS NOT NULL THEN
    NEW.cnpj := regexp_replace(NEW.cnpj, '\D', '', 'g');
    NEW.has_cnpj := true;
    NEW.cnpj_declared := true;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_worker_cnpj_declaration() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_worker_cnpj_declaration BEFORE INSERT OR UPDATE OF cnpj, has_cnpj, cnpj_declared ON public.workers FOR EACH ROW EXECUTE FUNCTION public.record_worker_cnpj_declaration();
CREATE OR REPLACE FUNCTION public.record_approved_cnpj_declaration() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.status='approved' AND NEW.worker_id IS NOT NULL AND NEW.data->>'has_cnpj' IN ('Sim','Não') THEN
    UPDATE public.workers SET cnpj_declared=true WHERE id=NEW.worker_id AND cnpj_declared=false;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.record_approved_cnpj_declaration() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_approved_cnpj_declaration AFTER UPDATE OF status, worker_id ON public.worker_registration_submissions FOR EACH ROW EXECUTE FUNCTION public.record_approved_cnpj_declaration();