-- Somente leitura. Executar na homologação antes da instalação autorizada.
-- Não elimina nem altera exceções. IDs permitem revisão administrativa sem expor chaves no relatório.
SELECT cpf_normalized, array_agg(id ORDER BY created_at) AS worker_ids
FROM public.workers WHERE deleted_at IS NULL
GROUP BY cpf_normalized HAVING count(*)>1;

-- Após instalar os novos normalizadores no ambiente isolado:
SELECT worker_id, owner_type, method_type, md5(public.registration_payment_identity(m)) AS identity_hash,
       array_agg(id ORDER BY created_at) AS payment_ids
FROM public.worker_payment_methods m WHERE deleted_at IS NULL
GROUP BY worker_id, owner_type, method_type, public.registration_payment_identity(m) HAVING count(*)>1;

SELECT worker_id, array_agg(id ORDER BY created_at) AS preferred_ids
FROM public.worker_payment_methods WHERE deleted_at IS NULL AND is_preferred
GROUP BY worker_id HAVING count(*)>1;

SELECT worker_id, document_type_id, md5(file_path) AS path_hash, array_agg(id ORDER BY created_at) AS document_ids
FROM public.worker_documents WHERE deleted_at IS NULL AND file_path IS NOT NULL
GROUP BY worker_id, document_type_id, file_path HAVING count(*)>1;