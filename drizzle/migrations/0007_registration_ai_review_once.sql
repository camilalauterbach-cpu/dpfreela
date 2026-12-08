ALTER TABLE public.worker_registration_submissions
  ADD COLUMN IF NOT EXISTS ai_review_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ai_review jsonb;

COMMENT ON COLUMN public.worker_registration_submissions.ai_review_count IS 'Number of AI analyses run for this pre-registration (max 1 enforced in the edge function).';
COMMENT ON COLUMN public.worker_registration_submissions.ai_review IS 'Stored AI review result (advisory only).';