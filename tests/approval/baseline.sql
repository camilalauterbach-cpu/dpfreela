-- Esquema representativo derivado da inspeção somente-leitura em 10/12/2026.
-- Sem dados reais. auth.uid é adaptado a claims transacionais do PostgreSQL local.
CREATE SCHEMA auth;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF; END $$;
CREATE TYPE public.app_role AS ENUM ('admin','manager','operator','viewer');
CREATE TYPE public.document_storage_scope AS ENUM ('worker','employment_link');
CREATE TYPE public.document_validity_mode AS ENUM ('fixed_duration','explicit_date','no_expiry');
CREATE TYPE public.document_validity_unit AS ENUM ('day','month','year');
CREATE TYPE public.document_completion_requirement AS ENUM ('required','optional');
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
CREATE TABLE public.user_roles(user_id uuid NOT NULL, role public.app_role NOT NULL);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.has_any_role(_user_id uuid,_roles public.app_role[]) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=ANY(_roles)) AND (auth.uid() IS NULL OR _user_id=auth.uid() OR EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role IN ('admin','manager'))) $$;
CREATE FUNCTION public.is_valid_cpf(_cpf text) RETURNS boolean LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=public,pg_temp AS $$
DECLARE v text := regexp_replace(_cpf,'\D','','g'); d1 int; d2 int; s int; i int;
BEGIN
 IF length(v)<>11 OR v ~ '^(\d)\1{10}$' THEN RETURN false; END IF;
 s:=0; FOR i IN 1..9 LOOP s:=s+substring(v,i,1)::int*(11-i); END LOOP;
 d1:=(s*10)%11; IF d1=10 THEN d1:=0; END IF; IF d1<>substring(v,10,1)::int THEN RETURN false; END IF;
 s:=0; FOR i IN 1..10 LOOP s:=s+substring(v,i,1)::int*(12-i); END LOOP;
 d2:=(s*10)%11; IF d2=10 THEN d2:=0; END IF; RETURN d2=substring(v,11,1)::int;
END $$;
CREATE TABLE public.document_types (id uuid DEFAULT gen_random_uuid() NOT NULL, code text NOT NULL, name text NOT NULL, category text DEFAULT 'other'::text NOT NULL, has_expiration boolean DEFAULT false NOT NULL, default_validity_days integer, requires_file boolean DEFAULT true NOT NULL, is_active boolean DEFAULT true NOT NULL, needs_review boolean DEFAULT false NOT NULL, notes text, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, created_by uuid, storage_scope document_storage_scope, display_order integer DEFAULT 0 NOT NULL, validity_mode document_validity_mode, validity_value integer, validity_unit document_validity_unit, completion_requirement document_completion_requirement DEFAULT 'optional'::document_completion_requirement NOT NULL, show_in_worker_checklist boolean DEFAULT false NOT NULL);
CREATE TABLE public.events (id uuid DEFAULT gen_random_uuid() NOT NULL, company_id uuid, name text NOT NULL, description text, location text, city text, state text, start_date date, end_date date, status text DEFAULT 'planned'::text NOT NULL, notes text, deleted_at timestamp with time zone, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, requires_epi_form boolean DEFAULT false NOT NULL, requires_service_order boolean DEFAULT false NOT NULL, required_nrs text[] DEFAULT '{}'::text[] NOT NULL, required_nrs_other text, public_form_token text, public_form_enabled boolean DEFAULT false NOT NULL);
CREATE TABLE public.worker_documents (id uuid DEFAULT gen_random_uuid() NOT NULL, worker_id uuid NOT NULL, document_type text NOT NULL, document_number text, issuing_authority text, issue_date date, expiry_date date, file_path text, file_name text, file_size bigint, mime_type text, notes text, deleted_at timestamp with time zone, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, status text DEFAULT 'pending'::text NOT NULL, category text, document_type_id uuid, is_current boolean DEFAULT false NOT NULL, revision_managed boolean DEFAULT false NOT NULL, supersedes_id uuid, superseded_at timestamp with time zone, revision_type text, revision_reason text, idempotency_key uuid, expiry_source text, validity_rule_snapshot jsonb, expiry_override_reason text, created_by uuid);
CREATE TABLE public.worker_payment_methods (id uuid DEFAULT gen_random_uuid() NOT NULL, worker_id uuid NOT NULL, method_type text NOT NULL, bank_name text, bank_code text, agency text, account_number text, account_type text, pix_key_type text, pix_key text, is_preferred boolean DEFAULT false NOT NULL, notes text, deleted_at timestamp with time zone, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, holder_name text, holder_cpf text, owner_type text DEFAULT 'pf'::text NOT NULL, holder_document text);
CREATE TABLE public.worker_registration_submissions (id uuid DEFAULT gen_random_uuid() NOT NULL, event_id uuid NOT NULL, full_name text NOT NULL, cpf_normalized text NOT NULL, data jsonb DEFAULT '{}'::jsonb NOT NULL, status text DEFAULT 'pending'::text NOT NULL, worker_id uuid, reviewed_by uuid, reviewed_at timestamp with time zone, review_notes text, created_at timestamp with time zone DEFAULT now() NOT NULL, ip_hash text, user_agent text, files jsonb DEFAULT '[]'::jsonb NOT NULL, ai_review_count integer DEFAULT 0 NOT NULL, ai_review jsonb);
CREATE TABLE public.workers (id uuid DEFAULT gen_random_uuid() NOT NULL, full_name text NOT NULL, nickname text, cpf text NOT NULL, rg text, birth_date date, gender text, marital_status text, nationality text DEFAULT 'Brasileira'::text, phone_main text, phone_secondary text, email text, address text, neighborhood text, city text, state text, zip_code text, emergency_contact_name text, emergency_contact_phone text, shirt_size text, shoe_size text, blood_type text, allergies text, medical_conditions text, notes text, deleted_at timestamp with time zone, created_at timestamp with time zone DEFAULT now() NOT NULL, updated_at timestamp with time zone DEFAULT now() NOT NULL, social_name text, race_color text, education_level text, birth_country text DEFAULT 'Brasil'::text, mother_name text, father_name text, nis_pis text, rg_issuer text, rg_state text, ctps_number text, ctps_series text, ctps_state text, is_pcd boolean DEFAULT false NOT NULL, is_rehabilitated boolean DEFAULT false NOT NULL, pcd_type text, pcd_notes text, birth_city text, birth_state text, rg_issue_date date, cpf_normalized text GENERATED ALWAYS AS (regexp_replace(COALESCE(cpf, ''::text), '\D'::text, ''::text, 'g'::text)) STORED, linked_profile_id uuid, merged_into_worker_id uuid, merged_at timestamp with time zone, merged_by uuid, registration_status text DEFAULT 'incomplete'::text NOT NULL, has_cnpj boolean DEFAULT false NOT NULL, cnpj text, company_name text, declared_nrs jsonb DEFAULT '[]'::jsonb NOT NULL, declared_nr_other text, cnpj_declared boolean DEFAULT false NOT NULL, company_registry jsonb);
ALTER TABLE public.workers ADD CONSTRAINT workers_pkey PRIMARY KEY (id);
ALTER TABLE public.worker_payment_methods ADD CONSTRAINT worker_payment_methods_pkey PRIMARY KEY (id);
ALTER TABLE public.worker_documents ADD CONSTRAINT worker_documents_pkey PRIMARY KEY (id);
ALTER TABLE public.worker_registration_submissions ADD CONSTRAINT worker_registration_submissions_pkey PRIMARY KEY (id);
ALTER TABLE public.events ADD PRIMARY KEY(id);
ALTER TABLE public.document_types ADD PRIMARY KEY(id);
ALTER TABLE public.workers ADD CONSTRAINT workers_cpf_check CHECK ((cpf ~ '^\d{11}$'::text));
ALTER TABLE public.workers ADD CONSTRAINT workers_cpf_key UNIQUE (cpf);
ALTER TABLE public.workers ADD CONSTRAINT workers_merged_into_worker_id_fkey FOREIGN KEY (merged_into_worker_id) REFERENCES workers(id);
ALTER TABLE public.workers ADD CONSTRAINT workers_registration_status_check CHECK ((registration_status = ANY (ARRAY['complete'::text, 'incomplete'::text])));
ALTER TABLE public.workers ADD CONSTRAINT workers_valid_cpf_check CHECK (((deleted_at IS NOT NULL) OR (cpf_normalized IS NULL) OR (cpf_normalized = ''::text) OR is_valid_cpf(cpf_normalized)));
ALTER TABLE public.worker_payment_methods ADD CONSTRAINT worker_payment_methods_account_type_check CHECK (((account_type IS NULL) OR (account_type = ANY (ARRAY['checking'::text, 'savings'::text]))));
ALTER TABLE public.worker_payment_methods ADD CONSTRAINT worker_payment_methods_method_type_check CHECK ((method_type = ANY (ARRAY['bank_account'::text, 'pix'::text])));
ALTER TABLE public.worker_payment_methods ADD CONSTRAINT worker_payment_methods_pix_key_type_check CHECK (((pix_key_type IS NULL) OR (pix_key_type = ANY (ARRAY['cpf'::text, 'cnpj'::text, 'phone'::text, 'email'::text, 'random'::text]))));
ALTER TABLE public.worker_payment_methods ADD CONSTRAINT worker_payment_methods_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE;
ALTER TABLE public.worker_documents ADD CONSTRAINT chk_wd_current_not_superseded CHECK ((NOT (is_current AND (superseded_at IS NOT NULL))));
ALTER TABLE public.worker_documents ADD CONSTRAINT chk_wd_revmanaged_needs_type CHECK (((NOT revision_managed) OR (document_type_id IS NOT NULL)));
ALTER TABLE public.worker_documents ADD CONSTRAINT chk_wd_revtype_valid CHECK (((NOT revision_managed) OR (revision_type = ANY (ARRAY['initial'::text, 'renewal'::text, 'replacement'::text, 'correction'::text]))));
ALTER TABLE public.worker_documents ADD CONSTRAINT chk_wd_superseded_not_current CHECK (((superseded_at IS NULL) OR (NOT is_current)));
ALTER TABLE public.worker_documents ADD CONSTRAINT chk_wd_supersedes_not_self CHECK (((supersedes_id IS NULL) OR (supersedes_id <> id)));
ALTER TABLE public.worker_documents ADD CONSTRAINT worker_documents_document_type_id_fkey FOREIGN KEY (document_type_id) REFERENCES document_types(id) ON DELETE SET NULL;
ALTER TABLE public.worker_documents ADD CONSTRAINT worker_documents_supersedes_id_fkey FOREIGN KEY (supersedes_id) REFERENCES worker_documents(id) ON DELETE RESTRICT;
ALTER TABLE public.worker_documents ADD CONSTRAINT worker_documents_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE;
ALTER TABLE public.worker_registration_submissions ADD CONSTRAINT worker_registration_submissions_event_id_fkey FOREIGN KEY (event_id) REFERENCES events(id);
ALTER TABLE public.worker_registration_submissions ADD CONSTRAINT worker_registration_submissions_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));
ALTER TABLE public.worker_registration_submissions ADD CONSTRAINT worker_registration_submissions_worker_id_fkey FOREIGN KEY (worker_id) REFERENCES workers(id);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.workers TO authenticated;
GRANT ALL ON public.workers TO service_role;
ALTER TABLE public.workers ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff ON public.workers TO authenticated USING (public.has_any_role(auth.uid(),ARRAY['admin','manager','operator']::public.app_role[])) WITH CHECK (public.has_any_role(auth.uid(),ARRAY['admin','manager','operator']::public.app_role[]));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.worker_payment_methods TO authenticated;
GRANT ALL ON public.worker_payment_methods TO service_role;
ALTER TABLE public.worker_payment_methods ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff ON public.worker_payment_methods TO authenticated USING (public.has_any_role(auth.uid(),ARRAY['admin','manager','operator']::public.app_role[])) WITH CHECK (public.has_any_role(auth.uid(),ARRAY['admin','manager','operator']::public.app_role[]));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.worker_documents TO authenticated;
GRANT ALL ON public.worker_documents TO service_role;
ALTER TABLE public.worker_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff ON public.worker_documents TO authenticated USING (public.has_any_role(auth.uid(),ARRAY['admin','manager','operator']::public.app_role[])) WITH CHECK (public.has_any_role(auth.uid(),ARRAY['admin','manager','operator']::public.app_role[]));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.worker_registration_submissions TO authenticated;
GRANT ALL ON public.worker_registration_submissions TO service_role;
ALTER TABLE public.worker_registration_submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff ON public.worker_registration_submissions TO authenticated USING (public.has_any_role(auth.uid(),ARRAY['admin','manager','operator']::public.app_role[])) WITH CHECK (public.has_any_role(auth.uid(),ARRAY['admin','manager','operator']::public.app_role[]));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.events TO authenticated;
GRANT ALL ON public.events TO service_role;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff ON public.events TO authenticated USING (public.has_any_role(auth.uid(),ARRAY['admin','manager','operator']::public.app_role[])) WITH CHECK (public.has_any_role(auth.uid(),ARRAY['admin','manager','operator']::public.app_role[]));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.document_types TO authenticated;
GRANT ALL ON public.document_types TO service_role;
ALTER TABLE public.document_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY staff ON public.document_types TO authenticated USING (public.has_any_role(auth.uid(),ARRAY['admin','manager','operator']::public.app_role[])) WITH CHECK (public.has_any_role(auth.uid(),ARRAY['admin','manager','operator']::public.app_role[]));
CREATE UNIQUE INDEX uq_worker_documents_current_revision_managed ON public.worker_documents USING btree (worker_id, document_type_id) WHERE ((revision_managed = true) AND (is_current = true) AND (deleted_at IS NULL) AND (document_type_id IS NOT NULL));
CREATE UNIQUE INDEX uq_worker_documents_idempotency_key ON public.worker_documents USING btree (idempotency_key) WHERE (idempotency_key IS NOT NULL);
CREATE UNIQUE INDEX idx_worker_payment_preferred ON public.worker_payment_methods USING btree (worker_id) WHERE ((is_preferred = true) AND (deleted_at IS NULL));
CREATE UNIQUE INDEX workers_unique_active_cpf ON public.workers USING btree (cpf_normalized) WHERE ((deleted_at IS NULL) AND (cpf_normalized IS NOT NULL) AND (cpf_normalized <> ''::text) AND (length(cpf_normalized) = 11));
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
