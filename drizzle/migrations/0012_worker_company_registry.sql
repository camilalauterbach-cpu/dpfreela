ALTER TABLE public.workers ADD COLUMN company_registry jsonb;
COMMENT ON COLUMN public.workers.company_registry IS 'Public BrasilAPI company snapshot; cadastral status is not proof of eligibility to contract.';
CREATE OR REPLACE FUNCTION public.guard_worker_company_registry() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF NOT NEW.has_cnpj OR NEW.company_registry->>'cnpj' IS DISTINCT FROM regexp_replace(coalesce(NEW.cnpj,''),'\D','','g') THEN NEW.company_registry := NULL; END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.guard_worker_company_registry() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_worker_company_registry BEFORE INSERT OR UPDATE ON public.workers FOR EACH ROW EXECUTE FUNCTION public.guard_worker_company_registry();
CREATE OR REPLACE FUNCTION public.record_approved_company_registry() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.status='approved' AND NEW.worker_id IS NOT NULL AND jsonb_typeof(NEW.data->'company_registry')='object' THEN
    UPDATE public.workers SET company_registry=NEW.data->'company_registry'
    WHERE id=NEW.worker_id AND company_registry IS NULL AND has_cnpj AND regexp_replace(coalesce(cnpj,''),'\D','','g')=NEW.data->'company_registry'->>'cnpj';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.record_approved_company_registry() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_approved_company_registry AFTER UPDATE OF status, worker_id ON public.worker_registration_submissions FOR EACH ROW EXECUTE FUNCTION public.record_approved_company_registry();