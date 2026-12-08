ALTER TABLE public.events ADD COLUMN IF NOT EXISTS public_form_token text UNIQUE;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS public_form_enabled boolean NOT NULL DEFAULT false;

CREATE TABLE public.worker_registration_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id),
  full_name text NOT NULL,
  cpf_normalized text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  worker_id uuid REFERENCES public.workers(id),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.worker_registration_submissions(event_id, status);
GRANT SELECT ON public.worker_registration_submissions TO authenticated;
GRANT ALL ON public.worker_registration_submissions TO service_role;
ALTER TABLE public.worker_registration_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "staff read submissions" ON public.worker_registration_submissions
  FOR SELECT TO authenticated
  USING (public.has_any_role(auth.uid(), ARRAY['admin','manager','operator']::public.app_role[]));

CREATE OR REPLACE FUNCTION public.set_event_public_form(p_event_id uuid, p_enabled boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $f$
DECLARE v_token text;
BEGIN
  IF NOT public.has_any_role(auth.uid(), ARRAY['admin','manager','operator']::public.app_role[]) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE='42501';
  END IF;
  UPDATE public.events
     SET public_form_enabled = p_enabled,
         public_form_token = COALESCE(public_form_token, encode(extensions.gen_random_bytes(18),'hex'))
   WHERE id = p_event_id AND deleted_at IS NULL
   RETURNING public_form_token INTO v_token;
  IF v_token IS NULL THEN RAISE EXCEPTION 'event_not_found'; END IF;
  RETURN v_token;
END $f$;
REVOKE EXECUTE ON FUNCTION public.set_event_public_form(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_event_public_form(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_registration_submission(p_id uuid, p_decision text, p_notes text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $f$
DECLARE s record; d jsonb; v_worker uuid;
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
  SELECT id INTO v_worker FROM public.workers WHERE cpf_normalized = s.cpf_normalized AND deleted_at IS NULL LIMIT 1;
  IF v_worker IS NULL THEN
    INSERT INTO public.workers (full_name, cpf, birth_date, phone_main, email, address, neighborhood, city, state, zip_code, mother_name)
    VALUES (s.full_name, s.cpf_normalized, nullif(d->>'birth_date','')::date, nullif(d->>'phone_main',''), nullif(d->>'email',''),
            nullif(d->>'address',''), nullif(d->>'neighborhood',''), nullif(d->>'city',''), nullif(d->>'state',''), nullif(d->>'zip_code',''), nullif(d->>'mother_name',''))
    RETURNING id INTO v_worker;
  ELSE
    UPDATE public.workers SET
      birth_date = COALESCE(birth_date, nullif(d->>'birth_date','')::date),
      phone_main = COALESCE(nullif(d->>'phone_main',''), phone_main),
      email = COALESCE(nullif(d->>'email',''), email),
      address = COALESCE(nullif(d->>'address',''), address),
      neighborhood = COALESCE(nullif(d->>'neighborhood',''), neighborhood),
      city = COALESCE(nullif(d->>'city',''), city),
      state = COALESCE(nullif(d->>'state',''), state),
      zip_code = COALESCE(nullif(d->>'zip_code',''), zip_code),
      mother_name = COALESCE(mother_name, nullif(d->>'mother_name','')),
      updated_at = now()
    WHERE id = v_worker;
  END IF;
  UPDATE public.worker_registration_submissions
     SET status='approved', worker_id=v_worker, reviewed_by=auth.uid(), reviewed_at=now(), review_notes=p_notes WHERE id=p_id;
  RETURN v_worker;
END $f$;
REVOKE EXECUTE ON FUNCTION public.review_registration_submission(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_registration_submission(uuid, text, text) TO authenticated;