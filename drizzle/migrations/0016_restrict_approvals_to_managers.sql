CREATE OR REPLACE FUNCTION public.guard_link_document_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_any_role(auth.uid(), ARRAY['admin','manager']::app_role[]) THEN
    RETURN NEW;
  END IF;
  IF NEW.status IN ('approved','aprovado','valid','validated')
     AND (TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status) THEN
    RAISE EXCEPTION 'Somente administradores e gerentes podem aprovar documentos.' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status IN ('approved','aprovado','valid','validated')
     AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Somente administradores e gerentes podem alterar documentos aprovados.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_link_document_approval ON public.employment_link_documents;
CREATE TRIGGER trg_guard_link_document_approval BEFORE INSERT OR UPDATE ON public.employment_link_documents
FOR EACH ROW EXECUTE FUNCTION public.guard_link_document_approval();

CREATE OR REPLACE FUNCTION public.guard_payroll_batch_status()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_any_role(auth.uid(), ARRAY['admin','manager']::app_role[]) THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status IN ('approved','completed') OR NEW.paid_at IS NOT NULL THEN
      RAISE EXCEPTION 'Somente administradores e gerentes podem aprovar ou marcar lotes como pagos.' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND (NEW.status IN ('approved','completed') OR OLD.status IN ('approved','completed'))
     OR NEW.paid_at IS DISTINCT FROM OLD.paid_at THEN
    RAISE EXCEPTION 'Somente administradores e gerentes podem aprovar ou marcar lotes como pagos.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_payroll_batch_status ON public.payroll_batches;
CREATE TRIGGER trg_guard_payroll_batch_status BEFORE INSERT OR UPDATE ON public.payroll_batches
FOR EACH ROW EXECUTE FUNCTION public.guard_payroll_batch_status();