ALTER TABLE public.workers ADD COLUMN IF NOT EXISTS no_pj_account boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.workers.no_pj_account IS 'Worker has a CNPJ (e.g. MEI) but no PJ bank account; payments go to the PF account.';
UPDATE public.document_types SET completion_requirement = 'optional', updated_at = now() WHERE code = 'bank_document';
SELECT public.recompute_all_workers_registration_status();