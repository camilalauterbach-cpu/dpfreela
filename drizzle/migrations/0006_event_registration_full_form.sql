ALTER TABLE public.worker_registration_submissions
  ADD COLUMN IF NOT EXISTS ip_hash text,
  ADD COLUMN IF NOT EXISTS user_agent text,
  ADD COLUMN IF NOT EXISTS files jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION public.trg_events_public_form_default()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $$
BEGIN
  IF NEW.public_form_token IS NULL THEN
    NEW.public_form_token := encode(extensions.gen_random_bytes(18),'hex');
    NEW.public_form_enabled := true;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_events_public_form_default ON public.events;
CREATE TRIGGER trg_events_public_form_default BEFORE INSERT ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.trg_events_public_form_default();
UPDATE public.events SET public_form_token = encode(extensions.gen_random_bytes(18),'hex') WHERE public_form_token IS NULL;

CREATE OR REPLACE FUNCTION public.review_registration_submission(p_id uuid, p_decision text, p_notes text DEFAULT NULL::text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE s record; d jsonb; v_worker uuid; v_addr text; f jsonb; v_type record;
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
    updated_at = now()
  WHERE id = v_worker;

  IF nullif(d->>'pix_key','') IS NOT NULL AND (d->>'pix_key_type') IN ('cpf','phone','email','random')
     AND NOT EXISTS (SELECT 1 FROM public.worker_payment_methods WHERE worker_id = v_worker AND deleted_at IS NULL) THEN
    INSERT INTO public.worker_payment_methods (worker_id, method_type, pix_key_type, pix_key, is_preferred, holder_name, holder_cpf)
    VALUES (v_worker, 'pix', d->>'pix_key_type', d->>'pix_key', true, s.full_name, s.cpf_normalized);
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