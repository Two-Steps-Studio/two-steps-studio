-- Współpraca: submissions from the /collaborate page (decision 7). Kinds:
-- a collaboration on a project, an idea, a business contact. Applying for a
-- role stays in recruitment_applications; the admin queue shows both.
--
-- Written only by /api/submissions with the service role (guests may send
-- a business contact, and the API also applies a per-IP limit). The
-- database adds its own limit per e-mail address, so the API cannot be the
-- only gate. A signed-in sender can read their own submissions.
--
-- Retention (decision 14): a closed submission, and a decided recruitment
-- application, is deleted 12 months after it was closed. purge_closed_
-- submissions() does it; it is scheduled daily with pg_cron when the
-- extension is enabled (Supabase: Database > Extensions > pg_cron),
-- otherwise run it by hand or from the bot.
--
-- Requires secure-profile-identity.sql and add-projects.sql.
-- Run once in the Supabase SQL Editor; it is one transaction.

BEGIN;

CREATE TABLE IF NOT EXISTS public.submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('collaboration', 'idea', 'business')),
  -- The sender's account when signed in; guests leave it empty.
  profile_id text REFERENCES public.profiles(id) ON DELETE SET NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  email text NOT NULL CHECK (char_length(email) <= 254 AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  discord text CHECK (discord IS NULL OR char_length(discord) <= 100),
  company text CHECK (company IS NULL OR char_length(company) <= 150),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 150),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 1 AND 5000),
  link text CHECK (link IS NULL OR (link ~ '^https?://' AND char_length(link) <= 500)),
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'in_review', 'accepted', 'rejected', 'closed')),
  staff_note text CHECK (staff_note IS NULL OR char_length(staff_note) <= 2000),
  reviewed_by text REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Set when the status becomes accepted / rejected / closed; the
  -- 12-month retention counts from here.
  closed_at timestamptz
);
CREATE INDEX IF NOT EXISTS submissions_queue_idx ON public.submissions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS submissions_email_idx ON public.submissions (lower(email), created_at DESC);
CREATE INDEX IF NOT EXISTS submissions_profile_idx ON public.submissions (profile_id) WHERE profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS submissions_closed_idx ON public.submissions (closed_at) WHERE closed_at IS NOT NULL;

-- updated_at / closed_at follow the status; 5 submissions per address per
-- day, whoever inserts them.
CREATE OR REPLACE FUNCTION public.submissions_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'INSERT' THEN
    NEW.status := 'new';
    NEW.closed_at := NULL;
    IF (SELECT count(*) FROM public.submissions s
        WHERE lower(s.email) = lower(NEW.email)
          AND s.created_at > now() - interval '24 hours') >= 5 THEN
      RAISE EXCEPTION 'Too many submissions from this address today' USING ERRCODE = '54000';
    END IF;
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.closed_at := CASE WHEN NEW.status IN ('accepted', 'rejected', 'closed') THEN now() END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS submissions_before_write ON public.submissions;
CREATE TRIGGER submissions_before_write BEFORE INSERT OR UPDATE ON public.submissions
  FOR EACH ROW EXECUTE FUNCTION public.submissions_before_write();

-- Only the sender reads (their own, signed in); nobody writes from the browser.
REVOKE ALL ON public.submissions FROM anon, authenticated;
GRANT SELECT ON public.submissions TO authenticated;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Submissions - read own" ON public.submissions;
CREATE POLICY "Submissions - read own" ON public.submissions
  FOR SELECT TO authenticated
  USING (profile_id = public.auth_discord_id());

-- Decision 14. Returns how many rows went.
CREATE OR REPLACE FUNCTION public.purge_closed_submissions()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  n integer;
  m integer := 0;
BEGIN
  DELETE FROM public.submissions
  WHERE closed_at IS NOT NULL AND closed_at < now() - interval '12 months';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF to_regclass('public.recruitment_applications') IS NOT NULL THEN
    DELETE FROM public.recruitment_applications
    WHERE status IN ('accepted', 'rejected')
      AND reviewed_at IS NOT NULL AND reviewed_at < now() - interval '12 months';
    GET DIAGNOSTICS m = ROW_COUNT;
  END IF;
  RETURN n + m;
END;
$$;
REVOKE ALL ON FUNCTION public.purge_closed_submissions() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'purge-closed-submissions';
    PERFORM cron.schedule('purge-closed-submissions', '17 3 * * *',
      'SELECT public.purge_closed_submissions()');
  END IF;
END $$;

COMMIT;
