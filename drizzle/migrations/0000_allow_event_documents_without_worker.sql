ALTER TABLE public.employment_link_documents
  ALTER COLUMN worker_id DROP NOT NULL;

ALTER TABLE public.employment_link_documents
  DROP CONSTRAINT IF EXISTS chk_document_worker_scope;

ALTER TABLE public.employment_link_documents
  ADD CONSTRAINT chk_document_worker_scope CHECK (
    worker_id IS NOT NULL
    OR (
      event_id IS NOT NULL
      AND employment_link_id IS NULL
      AND link_group_worker_id IS NULL
    )
  );

COMMENT ON COLUMN public.employment_link_documents.worker_id IS
  'Trabalhador proprietário do documento; NULL somente para documentos exclusivos do evento.';