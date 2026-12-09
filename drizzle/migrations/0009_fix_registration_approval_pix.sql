ALTER TABLE public.worker_payment_methods DROP CONSTRAINT worker_payment_methods_pix_key_type_check;
ALTER TABLE public.worker_payment_methods ADD CONSTRAINT worker_payment_methods_pix_key_type_check
  CHECK (pix_key_type IS NULL OR pix_key_type IN ('cpf','cnpj','phone','email','random'));

CREATE OR REPLACE FUNCTION public.f_normalize_pix_key(p_type text, p_key text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE
    WHEN nullif(trim(coalesce(p_key,'')),'') IS NULL THEN NULL
    WHEN p_type IN ('cpf','cnpj','phone') THEN nullif(regexp_replace(p_key,'\D','','g'),'')
    WHEN p_type = 'email' THEN lower(trim(p_key))
    ELSE trim(p_key)
  END
$$;

CREATE OR REPLACE FUNCTION public.review_registration_submission(p_id uuid, p_decision text, p_notes text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  s record;
  d jsonb;
  v_worker uuid;
  v_addr text;
  f jsonb;
  v_type record;
  v_has_preferred boolean;
  v_pf_key text;
  v_pj_key text;
  v_cnpj text;
BEGIN
  IF NOT public.has_any_role(auth.uid(), ARRAY['admin','manager','operator']::public.app_role[]) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE='42501';
  END IF;
  SELECT * INTO s FROM public.worker_registration_submissions WHERE id = p_id FOR UPDATE;
  IF s IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
  IF s.status <> 'pending' THEN RAISE EXCEPTION 'already_reviewed'; END IF;
  IF p_decision = 'rejected' THEN
    UPDATE public.worker_registration_submissions
       SET status='rejected', reviewed_by=auth.uid(), reviewed_at=now(), review_notes=p_notes WHERE id=p_id;
    RETURN NULL;
  END IF;
  IF p_decision <> 'approved' THEN RAISE EXCEPTION 'invalid_decision'; END IF;
  d := s.data;
  v_pf_key := public.f_normalize_pix_key(d->>'pix_key_type', d->>'pix_key');
  v_pj_key := public.f_normalize_pix_key(d->>'pj_pix_key_type', d->>'pj_pix_key');
  v_cnpj := nullif(regexp_replace(coalesce(d->>'cnpj',''),'\D','','g'),'');
  v_addr := nullif(d->>'address','');
  IF nullif(d->>'street','') IS NOT NULL THEN
    v_addr := concat_ws(' ', nullif(d->>'street_type',''), d->>'street')
           || coalesce(', ' || nullif(d->>'address_number',''), '')
           || coalesce(' - ' || nullif(d->>'address_complement',''), '');
  END IF;
  SELECT id INTO v_worker FROM public.workers WHERE cpf_normalized = s.cpf_normalized AND deleted_at IS NULL LIMIT 1;
  IF v_worker IS NULL THEN
    INSERT INTO public.workers (full_name, cpf) VALUES (s.full_name, s.cpf_normalized) RETURNING id INTO v_worker;
  END IF;

  -- Only fills empty fields; never overwrites existing data.
  UPDATE public.workers SET
    social_name = COALESCE(nullif(social_name,''), nullif(d->>'social_name','')),
    birth_date = COALESCE(birth_date, nullif(d->>'birth_date','')::date),
    gender = COALESCE(nullif(gender,''), nullif(d->>'gender','')),
    race_color = COALESCE(nullif(race_color,''), nullif(d->>'race_color','')),
    marital_status = COALESCE(nullif(marital_status,''), nullif(d->>'marital_status','')),
    education_level = COALESCE(nullif(education_level,''), nullif(d->>'education_level','')),
    birth_city = COALESCE(nullif(birth_city,''), nullif(d->>'birth_city','')),
    birth_state = COALESCE(nullif(birth_state,''), nullif(d->>'birth_state','')),
    nationality = COALESCE(nullif(nationality,''), nullif(d->>'nationality','')),
    birth_country = COALESCE(nullif(birth_country,''), nullif(d->>'nationality','')),
    phone_main = COALESCE(nullif(phone_main,''), nullif(d->>'phone_main','')),
    email = COALESCE(nullif(email,''), nullif(d->>'email','')),
    address = COALESCE(nullif(address,''), v_addr),
    neighborhood = COALESCE(nullif(neighborhood,''), nullif(d->>'neighborhood','')),
    city = COALESCE(nullif(city,''), nullif(d->>'city','')),
    state = COALESCE(nullif(state,''), nullif(d->>'state','')),
    zip_code = COALESCE(nullif(zip_code,''), nullif(d->>'zip_code','')),
    rg = COALESCE(nullif(rg,''), nullif(d->>'rg','')),
    rg_issuer = COALESCE(nullif(rg_issuer,''), nullif(d->>'rg_issuer','')),
    rg_state = COALESCE(nullif(rg_state,''), nullif(d->>'rg_state','')),
    mother_name = COALESCE(nullif(mother_name,''), nullif(d->>'mother_name','')),
    father_name = COALESCE(nullif(father_name,''), nullif(d->>'father_name','')),
    has_cnpj = has_cnpj OR d->>'has_cnpj' = 'Sim',
    cnpj = COALESCE(nullif(cnpj,''), v_cnpj),
    company_name = COALESCE(nullif(company_name,''), nullif(d->>'company_name','')),
    declared_nrs = CASE
      WHEN jsonb_array_length(declared_nrs) = 0 AND jsonb_typeof(d->'nr_codes') = 'array' THEN d->'nr_codes'
      ELSE declared_nrs
    END,
    declared_nr_other = COALESCE(nullif(declared_nr_other,''), nullif(d->>'nr_other','')),
    updated_at = now()
  WHERE id = v_worker;

  SELECT EXISTS (
    SELECT 1 FROM public.worker_payment_methods
    WHERE worker_id = v_worker AND deleted_at IS NULL AND is_preferred
  ) INTO v_has_preferred;

  IF coalesce(d->>'pf_method_type', 'pix') = 'pix'
     AND v_pf_key IS NOT NULL
     AND d->>'pix_key_type' IN ('cpf','phone','email','random')
     AND NOT EXISTS (
       SELECT 1 FROM public.worker_payment_methods
       WHERE worker_id=v_worker AND owner_type='pf' AND method_type='pix'
         AND public.f_normalize_pix_key(pix_key_type, pix_key)=v_pf_key AND deleted_at IS NULL
     ) THEN
    INSERT INTO public.worker_payment_methods (
      worker_id, method_type, pix_key_type, pix_key, is_preferred,
      holder_name, holder_cpf, holder_document, owner_type
    ) VALUES (
      v_worker, 'pix', d->>'pix_key_type', v_pf_key, NOT v_has_preferred,
      s.full_name, s.cpf_normalized, s.cpf_normalized, 'pf'
    );
    v_has_preferred := true;
  ELSIF d->>'pf_method_type' = 'bank_account'
     AND nullif(d->>'pf_bank_name','') IS NOT NULL
     AND nullif(d->>'pf_agency','') IS NOT NULL
     AND nullif(d->>'pf_account_number','') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.worker_payment_methods
       WHERE worker_id=v_worker AND owner_type='pf' AND method_type='bank_account'
         AND account_number=d->>'pf_account_number' AND agency=d->>'pf_agency' AND deleted_at IS NULL
     ) THEN
    INSERT INTO public.worker_payment_methods (
      worker_id, method_type, bank_name, bank_code, agency, account_number, account_type,
      is_preferred, holder_name, holder_cpf, holder_document, owner_type
    ) VALUES (
      v_worker, 'bank_account', d->>'pf_bank_name', nullif(d->>'pf_bank_code',''),
      d->>'pf_agency', d->>'pf_account_number', d->>'pf_account_type', NOT v_has_preferred,
      s.full_name, s.cpf_normalized, s.cpf_normalized, 'pf'
    );
    v_has_preferred := true;
  END IF;

  IF d->>'has_cnpj' = 'Sim' AND d->>'pj_method_type' = 'pix'
     AND v_pj_key IS NOT NULL
     AND d->>'pj_pix_key_type' IN ('cnpj','cpf','phone','email','random')
     AND NOT EXISTS (
       SELECT 1 FROM public.worker_payment_methods
       WHERE worker_id=v_worker AND owner_type='pj' AND method_type='pix'
         AND public.f_normalize_pix_key(pix_key_type, pix_key)=v_pj_key AND deleted_at IS NULL
     ) THEN
    INSERT INTO public.worker_payment_methods (
      worker_id, method_type, pix_key_type, pix_key, is_preferred,
      holder_name, holder_document, owner_type
    ) VALUES (
      v_worker, 'pix', d->>'pj_pix_key_type', v_pj_key, false,
      nullif(d->>'company_name',''), v_cnpj, 'pj'
    );
  ELSIF d->>'has_cnpj' = 'Sim' AND d->>'pj_method_type' = 'bank_account'
     AND nullif(d->>'pj_bank_name','') IS NOT NULL
     AND nullif(d->>'pj_agency','') IS NOT NULL
     AND nullif(d->>'pj_account_number','') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.worker_payment_methods
       WHERE worker_id=v_worker AND owner_type='pj' AND method_type='bank_account'
         AND account_number=d->>'pj_account_number' AND agency=d->>'pj_agency' AND deleted_at IS NULL
     ) THEN
    INSERT INTO public.worker_payment_methods (
      worker_id, method_type, bank_name, bank_code, agency, account_number, account_type,
      is_preferred, holder_name, holder_document, owner_type
    ) VALUES (
      v_worker, 'bank_account', d->>'pj_bank_name', nullif(d->>'pj_bank_code',''),
      d->>'pj_agency', d->>'pj_account_number', d->>'pj_account_type', false,
      nullif(d->>'company_name',''), v_cnpj, 'pj'
    );
  END IF;

  FOR f IN SELECT * FROM jsonb_array_elements(s.files) LOOP
    SELECT id, code, category INTO v_type FROM public.document_types WHERE code = f->>'code' LIMIT 1;
    INSERT INTO public.worker_documents (worker_id, document_type, document_type_id, category, file_path, file_name, file_size, mime_type, status, is_current, notes)
    VALUES (v_worker, f->>'code', v_type.id, COALESCE(v_type.category, 'personal'), f->>'path', f->>'name', (f->>'size')::bigint, f->>'mime', 'pending',
            NOT EXISTS (SELECT 1 FROM public.worker_documents x WHERE x.worker_id = v_worker AND x.document_type_id = v_type.id AND x.is_current AND x.deleted_at IS NULL),
            'Enviado pelo formulário do evento');
  END LOOP;

  UPDATE public.worker_registration_submissions
     SET status='approved', worker_id=v_worker, reviewed_by=auth.uid(), reviewed_at=now(), review_notes=p_notes WHERE id=p_id;
  RETURN v_worker;
END $function$;