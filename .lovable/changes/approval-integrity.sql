-- PROPOSTA INCREMENTAL: validada somente em PostgreSQL descartável.
-- Não integra o journal; aplicar via ferramenta de migração APENAS após autorização.
-- Nenhum UPDATE/DELETE de trabalhadores, pagamentos ou documentos históricos nesta instalação.
CREATE OR REPLACE FUNCTION public.f_normalize_pix_key(p_type text, p_key text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE k text := nullif(trim(coalesce(p_key,'')), ''); d text;
BEGIN
 IF k IS NULL THEN RETURN NULL; END IF;
 IF p_type='cpf' THEN RETURN regexp_replace(k,'\D','','g'); END IF;
 IF p_type='cnpj' THEN RETURN upper(regexp_replace(k,'[./\s-]','','g')); END IF;
 IF p_type='email' THEN RETURN lower(k); END IF;
 IF p_type='phone' THEN
   d := regexp_replace(k,'\D','','g');
   IF left(k,1)='+' THEN RETURN '+'||d; END IF;
   IF length(d) IN (10,11) THEN RETURN '+55'||d; END IF;
   RETURN '+'||d;
 END IF;
 IF p_type='random' THEN
   d := lower(replace(k,'-',''));
   IF d ~ '^[0-9a-f]{32}$' THEN RETURN substr(d,1,8)||'-'||substr(d,9,4)||'-'||substr(d,13,4)||'-'||substr(d,17,4)||'-'||substr(d,21,12); END IF;
   RETURN lower(k);
 END IF;
 RETURN k;
END $$;

CREATE OR REPLACE FUNCTION public.registration_valid_identifier(p_kind text, p_value text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE c text; n integer; i integer; total integer; dv integer; weights integer[];
BEGIN
 IF p_kind='cpf' THEN
   IF coalesce(p_value,'') !~ '^[0-9.\s-]+$' THEN RETURN false; END IF;
   c := public.f_normalize_pix_key('cpf',p_value);
   IF c !~ '^[0-9]{11}$' OR c ~ '^([0-9])\1{10}$' THEN RETURN false; END IF;
   FOR n IN 9..10 LOOP
     total := 0;
     FOR i IN 1..n LOOP total := total + substr(c,i,1)::integer*(n+2-i); END LOOP;
     dv := (total*10)%11; IF dv=10 THEN dv:=0; END IF;
     IF dv <> substr(c,n+1,1)::integer THEN RETURN false; END IF;
   END LOOP;
   RETURN true;
 END IF;
 c := public.f_normalize_pix_key('cnpj',p_value);
 IF c IS NULL OR c !~ '^[A-Z0-9]{12}[0-9]{2}$' OR c ~ '^([0-9])\1{13}$' THEN RETURN false; END IF;
 FOR n IN 12..13 LOOP
   weights := CASE WHEN n=12 THEN ARRAY[5,4,3,2,9,8,7,6,5,4,3,2] ELSE ARRAY[6,5,4,3,2,9,8,7,6,5,4,3,2] END;
   total := 0;
   FOR i IN 1..n LOOP total := total+(ascii(substr(c,i,1))-48)*weights[i]; END LOOP;
   dv := total%11; dv := CASE WHEN dv<2 THEN 0 ELSE 11-dv END;
   IF dv <> substr(c,n+1,1)::integer THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.registration_valid_pix(p_type text, p_value text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE k text := public.f_normalize_pix_key(p_type,p_value);
BEGIN
 IF k IS NULL THEN RETURN false; END IF;
 RETURN CASE p_type
 WHEN 'cpf' THEN public.registration_valid_identifier('cpf',p_value)
 WHEN 'cnpj' THEN public.registration_valid_identifier('cnpj',p_value)
 WHEN 'email' THEN k ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
 WHEN 'phone' THEN trim(p_value) ~ '^\+?[0-9()[:space:].-]+$' AND k ~ '^\+[1-9][0-9]{9,14}$' AND (left(trim(p_value),1)='+' OR k ~ '^\+55[0-9]{10,11}$')
 WHEN 'random' THEN trim(p_value) ~* '^([0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'
 ELSE false END;
END $$;

-- Índice de CPF já existe na base auditada; pré-flight impede saneamento automático.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.workers WHERE deleted_at IS NULL AND nullif(cpf_normalized,'') IS NOT NULL GROUP BY cpf_normalized HAVING count(*)>1) THEN
   RAISE EXCEPTION 'historical_cpf_duplicates: obter relatório e revisão administrativa antes da instalação';
 END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS workers_unique_active_cpf ON public.workers(cpf_normalized)
 WHERE deleted_at IS NULL AND cpf_normalized IS NOT NULL AND cpf_normalized<>'' AND length(cpf_normalized)=11;

-- Índices novos são opcionais quando há exceções históricas; o guard transacional sempre protege novos inserts.
CREATE OR REPLACE FUNCTION public.registration_payment_identity(p public.worker_payment_methods)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public AS $$
 SELECT CASE WHEN p.method_type='pix' THEN jsonb_build_array(p.owner_type,p.method_type,p.pix_key_type,public.f_normalize_pix_key(p.pix_key_type,p.pix_key))::text
 ELSE jsonb_build_array(p.owner_type,p.method_type,lower(trim(p.bank_name)),upper(regexp_replace(p.agency,'[.[:space:]-]','','g')),upper(regexp_replace(p.account_number,'[.[:space:]-]','','g')),p.account_type)::text END
$$;
CREATE OR REPLACE FUNCTION public.registration_guard_payment_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.deleted_at IS NOT NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND NEW.worker_id=OLD.worker_id AND OLD.deleted_at IS NULL
   AND public.registration_payment_identity(NEW)=public.registration_payment_identity(OLD) THEN RETURN NEW; END IF;
 -- Todos os escritores de pagamentos, inclusive o cadastro manual, serializam pela ficha.
 PERFORM id FROM public.workers WHERE id=NEW.worker_id FOR UPDATE;
 IF EXISTS (SELECT 1 FROM public.worker_payment_methods m WHERE m.worker_id=NEW.worker_id AND m.id<>NEW.id AND m.deleted_at IS NULL AND public.registration_payment_identity(m)=public.registration_payment_identity(NEW)) THEN
   RAISE EXCEPTION 'payment_duplicate' USING ERRCODE='23505';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER registration_guard_payment_insert BEFORE INSERT OR UPDATE ON public.worker_payment_methods
 FOR EACH ROW EXECUTE FUNCTION public.registration_guard_payment_insert();

-- Nunca elimina exceções históricas. Índices só são criados se a base já comporta a regra.
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.worker_payment_methods WHERE deleted_at IS NULL AND method_type='pix'
   GROUP BY worker_id,owner_type,method_type,pix_key_type,public.f_normalize_pix_key(pix_key_type,pix_key) HAVING count(*)>1) THEN
   CREATE UNIQUE INDEX registration_unique_active_pix ON public.worker_payment_methods
     (worker_id,owner_type,method_type,pix_key_type,public.f_normalize_pix_key(pix_key_type,pix_key))
     WHERE deleted_at IS NULL AND method_type='pix';
 ELSE RAISE NOTICE 'historical_pix_duplicates: índice adiado; executar relatório de exceções. Guard ativo para novas gravações.'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.worker_payment_methods WHERE deleted_at IS NULL AND method_type='bank_account'
   GROUP BY worker_id,owner_type,method_type,lower(trim(bank_name)),upper(regexp_replace(agency,'[.[:space:]-]','','g')),upper(regexp_replace(account_number,'[.[:space:]-]','','g')),account_type HAVING count(*)>1) THEN
   CREATE UNIQUE INDEX registration_unique_active_bank ON public.worker_payment_methods
     (worker_id,owner_type,method_type,lower(trim(bank_name)),upper(regexp_replace(agency,'[.[:space:]-]','','g')),upper(regexp_replace(account_number,'[.[:space:]-]','','g')),account_type)
     WHERE deleted_at IS NULL AND method_type='bank_account';
 ELSE RAISE NOTICE 'historical_bank_duplicates: índice adiado; executar relatório de exceções. Guard ativo para novas gravações.'; END IF;
END $$;

ALTER TABLE public.worker_documents ADD COLUMN IF NOT EXISTS content_sha256 text;
ALTER TABLE public.worker_registration_submissions ADD COLUMN IF NOT EXISTS correction_history jsonb NOT NULL DEFAULT '[]'::jsonb;
COMMENT ON COLUMN public.worker_registration_submissions.correction_history IS 'Append-only staff correction snapshots; original submitted answers are preserved.';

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
  v_existing public.workers%ROWTYPE;
  v_has_company boolean;
  v_field text;
  v_owner text;
  v_method text;
  v_key_type text;
  v_key text;
  v_prefix text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_any_role(auth.uid(), ARRAY['admin','manager','operator']::public.app_role[]) THEN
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
  IF p_decision IS NULL OR p_decision <> 'approved' THEN RAISE EXCEPTION 'invalid_decision'; END IF;
  d := s.data;
  v_pf_key := public.f_normalize_pix_key(d->>'pix_key_type', d->>'pix_key');
  v_pj_key := public.f_normalize_pix_key(d->>'pj_pix_key_type', d->>'pj_pix_key');
  v_cnpj := public.f_normalize_pix_key('cnpj',d->>'cnpj');
  v_addr := nullif(d->>'address','');
  IF nullif(d->>'street','') IS NOT NULL THEN
    v_addr := concat_ws(' ', nullif(d->>'street_type',''), d->>'street')
           || coalesce(', ' || nullif(d->>'address_number',''), '')
           || coalesce(' - ' || nullif(d->>'address_complement',''), '');
  END IF;
  IF NOT public.registration_valid_identifier('cpf',s.cpf_normalized) THEN RAISE EXCEPTION 'invalid_cpf' USING ERRCODE='22023'; END IF;
  v_has_company := coalesce(d->>'has_cnpj'='Sim',false);
  IF coalesce(d->>'has_cnpj','') NOT IN ('','Sim','Não') OR (NOT v_has_company AND (v_cnpj IS NOT NULL OR nullif(d->>'pj_pix_key','') IS NOT NULL)) THEN
    RAISE EXCEPTION 'invalid_payment_method' USING ERRCODE='22023';
  END IF;
  IF v_has_company AND NOT public.registration_valid_identifier('cnpj',v_cnpj) THEN RAISE EXCEPTION 'invalid_cnpj' USING ERRCODE='22023'; END IF;
  IF v_has_company AND length(trim(coalesce(d->>'company_name',''))) < 2 THEN RAISE EXCEPTION 'invalid_company_name' USING ERRCODE='22023'; END IF;
  FOREACH v_owner IN ARRAY CASE WHEN v_has_company THEN ARRAY['pf','pj'] ELSE ARRAY['pf'] END LOOP
    v_prefix := v_owner||'_';
    v_method := CASE WHEN v_owner='pf' THEN coalesce(nullif(d->>'pf_method_type',''),'pix') ELSE d->>'pj_method_type' END;
    v_key_type := CASE WHEN v_owner='pf' THEN d->>'pix_key_type' ELSE d->>'pj_pix_key_type' END;
    v_key := CASE WHEN v_owner='pf' THEN d->>'pix_key' ELSE d->>'pj_pix_key' END;
    IF v_method='pix' THEN
      IF (v_owner='pf' AND v_key_type='cnpj') OR NOT public.registration_valid_pix(v_key_type,v_key) THEN
        RAISE EXCEPTION 'invalid_pix_%',v_owner USING ERRCODE='22023';
      END IF;
    ELSIF v_method='bank_account' THEN
      IF length(trim(coalesce(d->>(v_prefix||'bank_name'),'')))<2 OR nullif(trim(d->>(v_prefix||'agency')),'') IS NULL
         OR nullif(trim(d->>(v_prefix||'account_number')),'') IS NULL OR coalesce(d->>(v_prefix||'account_type'),'') NOT IN ('checking','savings') THEN
        RAISE EXCEPTION 'invalid_bank_%',v_owner USING ERRCODE='22023';
      END IF;
    ELSE RAISE EXCEPTION 'invalid_payment_method' USING ERRCODE='22023'; END IF;
  END LOOP;
  IF v_has_company AND d->>'pj_method_type'='pix' AND d->>'pj_pix_key_type'='cnpj' AND v_pj_key IS DISTINCT FROM v_cnpj THEN
    RAISE EXCEPTION 'cnpj_conflict' USING ERRCODE='22023';
  END IF;
  -- Mesmo CPF em solicitações diferentes: lock transacional + constraints existentes.
  PERFORM pg_advisory_xact_lock(hashtextextended('registration:cpf:'||s.cpf_normalized,0));
  SELECT * INTO v_existing FROM public.workers WHERE cpf_normalized=s.cpf_normalized AND deleted_at IS NULL FOR UPDATE;
  v_worker := v_existing.id;
  IF v_worker IS NULL AND EXISTS (SELECT 1 FROM public.workers WHERE cpf_normalized=s.cpf_normalized OR cpf=s.cpf_normalized) THEN
    RAISE EXCEPTION 'inactive_worker' USING ERRCODE='22023';
  END IF;
  IF v_has_company THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('registration:cnpj:'||v_cnpj,0));
    IF nullif(trim(v_existing.cnpj),'') IS NOT NULL AND public.f_normalize_pix_key('cnpj',v_existing.cnpj) IS DISTINCT FROM v_cnpj THEN
      RAISE EXCEPTION 'cnpj_conflict' USING ERRCODE='22023', DETAIL=jsonb_build_object('existing',v_existing.cnpj,'submitted',v_cnpj)::text;
    END IF;
    IF EXISTS (SELECT 1 FROM public.workers WHERE deleted_at IS NULL AND id IS DISTINCT FROM v_worker AND public.f_normalize_pix_key('cnpj',cnpj)=v_cnpj) THEN
      RAISE EXCEPTION 'cnpj_other_worker' USING ERRCODE='22023';
    END IF;
  END IF;
  IF v_worker IS NULL THEN
    INSERT INTO public.workers(full_name,cpf) VALUES (s.full_name,s.cpf_normalized) ON CONFLICT (cpf) DO NOTHING RETURNING id INTO v_worker;
    IF v_worker IS NULL THEN
      SELECT * INTO v_existing FROM public.workers WHERE cpf_normalized=s.cpf_normalized AND deleted_at IS NULL FOR UPDATE;
      v_worker := v_existing.id;
      IF v_worker IS NULL THEN RAISE EXCEPTION 'inactive_worker'; END IF;
      IF v_has_company AND nullif(trim(v_existing.cnpj),'') IS NOT NULL AND public.f_normalize_pix_key('cnpj',v_existing.cnpj)<>v_cnpj THEN RAISE EXCEPTION 'cnpj_conflict'; END IF;
    END IF;
  END IF;
  IF v_existing.id IS NOT NULL AND coalesce(p_notes,'') NOT LIKE 'DP_COMPLEMENTAR_SEM_SUBSTITUIR%' THEN
    FOREACH v_field IN ARRAY ARRAY['full_name','social_name','birth_date','mother_name','father_name','rg','phone_main','email','address','city','state','company_name'] LOOP
      IF nullif(trim(to_jsonb(v_existing)->>v_field),'') IS NOT NULL AND nullif(trim(CASE WHEN v_field='full_name' THEN s.full_name ELSE d->>v_field END),'') IS NOT NULL
        AND lower(trim(to_jsonb(v_existing)->>v_field)) IS DISTINCT FROM lower(trim(CASE WHEN v_field='full_name' THEN s.full_name ELSE d->>v_field END)) THEN
        RAISE EXCEPTION 'registration_conflict' USING ERRCODE='22023';
      END IF;
    END LOOP;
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
    has_cnpj = has_cnpj OR coalesce(d->>'has_cnpj' = 'Sim', false),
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
         AND pix_key_type=d->>'pix_key_type' AND public.f_normalize_pix_key(pix_key_type, pix_key)=v_pf_key AND deleted_at IS NULL
     ) THEN
    INSERT INTO public.worker_payment_methods (
      worker_id, method_type, pix_key_type, pix_key, is_preferred,
      holder_name, holder_cpf, holder_document, owner_type
    ) VALUES (
      v_worker, 'pix', d->>'pix_key_type', v_pf_key, NOT v_has_preferred,
      (SELECT full_name FROM public.workers WHERE id=v_worker), s.cpf_normalized, s.cpf_normalized, 'pf'
    );
    v_has_preferred := true;
  ELSIF d->>'pf_method_type' = 'bank_account'
     AND nullif(d->>'pf_bank_name','') IS NOT NULL
     AND nullif(d->>'pf_agency','') IS NOT NULL
     AND nullif(d->>'pf_account_number','') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.worker_payment_methods
       WHERE worker_id=v_worker AND owner_type='pf' AND method_type='bank_account'
         AND lower(trim(bank_name))=lower(trim(d->>'pf_bank_name')) AND account_type=d->>'pf_account_type'
         AND upper(regexp_replace(account_number,'[.[:space:]-]','','g'))=upper(regexp_replace(d->>'pf_account_number','[.[:space:]-]','','g')) AND upper(regexp_replace(agency,'[.[:space:]-]','','g'))=upper(regexp_replace(d->>'pf_agency','[.[:space:]-]','','g')) AND deleted_at IS NULL
     ) THEN
    INSERT INTO public.worker_payment_methods (
      worker_id, method_type, bank_name, bank_code, agency, account_number, account_type,
      is_preferred, holder_name, holder_cpf, holder_document, owner_type
    ) VALUES (
      v_worker, 'bank_account', d->>'pf_bank_name', nullif(d->>'pf_bank_code',''),
      d->>'pf_agency', d->>'pf_account_number', d->>'pf_account_type', NOT v_has_preferred,
      (SELECT full_name FROM public.workers WHERE id=v_worker), s.cpf_normalized, s.cpf_normalized, 'pf'
    );
    v_has_preferred := true;
  END IF;

  IF d->>'has_cnpj' = 'Sim' AND d->>'pj_method_type' = 'pix'
     AND v_pj_key IS NOT NULL
     AND d->>'pj_pix_key_type' IN ('cnpj','cpf','phone','email','random')
     AND NOT EXISTS (
       SELECT 1 FROM public.worker_payment_methods
       WHERE worker_id=v_worker AND owner_type='pj' AND method_type='pix'
         AND pix_key_type=d->>'pj_pix_key_type' AND public.f_normalize_pix_key(pix_key_type, pix_key)=v_pj_key AND deleted_at IS NULL
     ) THEN
    INSERT INTO public.worker_payment_methods (
      worker_id, method_type, pix_key_type, pix_key, is_preferred,
      holder_name, holder_document, owner_type
    ) VALUES (
      v_worker, 'pix', d->>'pj_pix_key_type', v_pj_key, false,
      (SELECT company_name FROM public.workers WHERE id=v_worker), v_cnpj, 'pj'
    );
  ELSIF d->>'has_cnpj' = 'Sim' AND d->>'pj_method_type' = 'bank_account'
     AND nullif(d->>'pj_bank_name','') IS NOT NULL
     AND nullif(d->>'pj_agency','') IS NOT NULL
     AND nullif(d->>'pj_account_number','') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.worker_payment_methods
       WHERE worker_id=v_worker AND owner_type='pj' AND method_type='bank_account'
         AND lower(trim(bank_name))=lower(trim(d->>'pj_bank_name')) AND account_type=d->>'pj_account_type'
         AND upper(regexp_replace(account_number,'[.[:space:]-]','','g'))=upper(regexp_replace(d->>'pj_account_number','[.[:space:]-]','','g')) AND upper(regexp_replace(agency,'[.[:space:]-]','','g'))=upper(regexp_replace(d->>'pj_agency','[.[:space:]-]','','g')) AND deleted_at IS NULL
     ) THEN
    INSERT INTO public.worker_payment_methods (
      worker_id, method_type, bank_name, bank_code, agency, account_number, account_type,
      is_preferred, holder_name, holder_document, owner_type
    ) VALUES (
      v_worker, 'bank_account', d->>'pj_bank_name', nullif(d->>'pj_bank_code',''),
      d->>'pj_agency', d->>'pj_account_number', d->>'pj_account_type', false,
      (SELECT company_name FROM public.workers WHERE id=v_worker), v_cnpj, 'pj'
    );
  END IF;

  FOR f IN SELECT * FROM jsonb_array_elements(s.files) LOOP
    SELECT id, code, category INTO v_type FROM public.document_types WHERE code = f->>'code' LIMIT 1;
    IF v_type.id IS NULL OR v_type.category='sst_nr' OR nullif(f->>'path','') IS NULL OR coalesce(f->>'size','') !~ '^[0-9]+$' THEN RAISE EXCEPTION 'invalid_document' USING ERRCODE='22023'; END IF;
    IF EXISTS (SELECT 1 FROM public.worker_documents x WHERE x.worker_id=v_worker AND (x.document_type_id=v_type.id OR (x.document_type_id IS NULL AND x.document_type=f->>'code')) AND x.deleted_at IS NULL
      AND (x.file_path=f->>'path' OR (nullif(f->>'sha256','') IS NOT NULL AND x.content_sha256=f->>'sha256'))) THEN CONTINUE; END IF;
    IF f ? 'sha256' AND coalesce(f->>'sha256','') !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'invalid_document' USING ERRCODE='22023'; END IF;
    INSERT INTO public.worker_documents (worker_id, document_type, document_type_id, category, file_path, file_name, file_size, mime_type, status, is_current, notes, content_sha256)
    VALUES (v_worker, f->>'code', v_type.id, COALESCE(v_type.category, 'personal'), f->>'path', f->>'name', (f->>'size')::bigint, f->>'mime', 'pending',
            NOT EXISTS (SELECT 1 FROM public.worker_documents x WHERE x.worker_id = v_worker AND (x.document_type_id = v_type.id OR (x.document_type_id IS NULL AND x.document_type=f->>'code')) AND x.is_current AND x.deleted_at IS NULL),
            'Enviado pelo formulário do evento', nullif(f->>'sha256',''));
  END LOOP;

  UPDATE public.worker_registration_submissions
     SET status='approved', worker_id=v_worker, reviewed_by=auth.uid(), reviewed_at=now(), review_notes=p_notes WHERE id=p_id;
  RETURN v_worker;
END $function$;
CREATE OR REPLACE FUNCTION public.record_worker_cnpj_declaration() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF nullif(trim(NEW.cnpj),'') IS NOT NULL THEN
    NEW.cnpj := public.f_normalize_pix_key('cnpj',NEW.cnpj);
    NEW.has_cnpj := true;
    NEW.cnpj_declared := true;
  END IF;
  RETURN NEW;
END;
$$;
CREATE OR REPLACE FUNCTION public.guard_worker_company_registry() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF TG_OP='UPDATE' AND NEW.cnpj IS NOT DISTINCT FROM OLD.cnpj AND NEW.has_cnpj IS NOT DISTINCT FROM OLD.has_cnpj
    AND NEW.company_registry IS NOT DISTINCT FROM OLD.company_registry THEN RETURN NEW; END IF;
  IF NOT NEW.has_cnpj OR NEW.company_registry->>'cnpj' IS DISTINCT FROM public.f_normalize_pix_key('cnpj',NEW.cnpj) THEN NEW.company_registry := NULL; END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.record_approved_company_registry() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.status='approved' AND NEW.worker_id IS NOT NULL AND jsonb_typeof(NEW.data->'company_registry')='object' THEN
    UPDATE public.workers SET company_registry=NEW.data->'company_registry'
    WHERE id=NEW.worker_id AND company_registry IS NULL AND has_cnpj AND public.f_normalize_pix_key('cnpj',cnpj)=public.f_normalize_pix_key('cnpj',NEW.data->'company_registry'->>'cnpj');
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.correct_registration_submission(p_id uuid, p_changes jsonb, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.worker_registration_submissions%ROWTYPE; k text;
BEGIN
 IF auth.uid() IS NULL OR NOT public.has_any_role(auth.uid(),ARRAY['admin','manager']::public.app_role[]) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501'; END IF;
 SELECT * INTO s FROM public.worker_registration_submissions WHERE id=p_id FOR UPDATE;
 IF s.id IS NULL THEN RAISE EXCEPTION 'not_found'; END IF;
 IF s.status<>'pending' THEN RAISE EXCEPTION 'already_reviewed'; END IF;
 IF length(trim(coalesce(p_reason,'')))<5 OR jsonb_typeof(p_changes) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'correction_not_allowed'; END IF;
 FOR k IN SELECT jsonb_object_keys(p_changes) LOOP
   IF k NOT IN ('has_cnpj','cnpj','company_name','pf_method_type','pix_key_type','pix_key','pf_bank_name','pf_bank_code','pf_agency','pf_account_number','pf_account_type','pj_method_type','pj_pix_key_type','pj_pix_key','pj_bank_name','pj_bank_code','pj_agency','pj_account_number','pj_account_type') OR jsonb_typeof(p_changes->k) IS DISTINCT FROM 'string' OR length(p_changes->>k)>200 THEN RAISE EXCEPTION 'correction_not_allowed'; END IF;
 END LOOP;
 UPDATE public.worker_registration_submissions SET data=data||p_changes,
 correction_history=correction_history||jsonb_build_array(jsonb_build_object('before',data,'changes',p_changes,'reason',trim(p_reason),'actor',auth.uid(),'at',now()))
 WHERE id=p_id;
 -- Não aprova nem modifica ficha, pagamentos, anexos ou histórico anterior.
END $$;
REVOKE EXECUTE ON FUNCTION public.review_registration_submission(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.review_registration_submission(uuid,text,text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.correct_registration_submission(uuid,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.correct_registration_submission(uuid,jsonb,text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.registration_guard_payment_insert() FROM PUBLIC,anon,authenticated;
REVOKE EXECUTE ON FUNCTION public.registration_payment_identity(public.worker_payment_methods) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.registration_payment_identity(public.worker_payment_methods) TO authenticated,service_role;
