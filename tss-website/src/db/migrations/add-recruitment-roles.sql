-- Recruitment: open roles ("kogo szukamy") and following an application.
--
-- recruitment_roles: ads written by staff in /admin/recruitment and shown on
-- /recruitment. Anyone reads the open ones; only the service role writes,
-- after the ADMIN check in /api/admin/recruitment/roles.
--
-- recruitment_applications gets the department, the role applied for, the
-- applicant's account and language, and a staff note. The steps between
-- "pending" and a decision ("talk", "trial") are new values of the existing
-- status column, so purge_closed_submissions() keeps deleting accepted and
-- rejected ones 12 months after reviewed_at. The table stays closed to the
-- browser (RLS with no policy).
--
-- Requires add-recruitment-applications.sql. Safe to run again.

BEGIN;

CREATE TABLE IF NOT EXISTS public.recruitment_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  area text NOT NULL CHECK (area IN ('studio', 'games', 'records', 'films', 'dev', 'discord')),
  title_pl text NOT NULL CHECK (char_length(btrim(title_pl)) BETWEEN 2 AND 100),
  title_en text CHECK (title_en IS NULL OR char_length(title_en) <= 100),
  description_pl text NOT NULL CHECK (char_length(btrim(description_pl)) BETWEEN 1 AND 3000),
  description_en text CHECK (description_en IS NULL OR char_length(description_en) <= 3000),
  -- The game, album or tool the person would work on.
  project text CHECK (project IS NULL OR char_length(project) <= 100),
  pay text NOT NULL CHECK (pay IN ('volunteer', 'share', 'paid')),
  open boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.recruitment_roles FROM anon, authenticated;
GRANT SELECT ON public.recruitment_roles TO anon, authenticated;
GRANT ALL ON public.recruitment_roles TO service_role;
ALTER TABLE public.recruitment_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Recruitment roles - read open" ON public.recruitment_roles;
CREATE POLICY "Recruitment roles - read open" ON public.recruitment_roles
  FOR SELECT TO anon, authenticated USING (open);

ALTER TABLE public.recruitment_applications
  ADD COLUMN IF NOT EXISTS area text
    CHECK (area IS NULL OR area IN ('studio', 'games', 'records', 'films', 'dev', 'discord')),
  ADD COLUMN IF NOT EXISTS role_id uuid REFERENCES public.recruitment_roles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS profile_id text REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS locale text CHECK (locale IS NULL OR locale IN ('pl', 'en')),
  ADD COLUMN IF NOT EXISTS staff_note text CHECK (staff_note IS NULL OR char_length(staff_note) <= 2000);

-- Older applications: "discord_admin" says where it belongs. "dev" was the
-- catch-all for everyone else, so those wait for staff to pick a department.
UPDATE public.recruitment_applications SET area = 'discord'
WHERE area IS NULL AND type = 'discord_admin';

CREATE INDEX IF NOT EXISTS recruitment_applications_role_idx
  ON public.recruitment_applications (role_id) WHERE role_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS recruitment_applications_profile_idx
  ON public.recruitment_applications (profile_id) WHERE profile_id IS NOT NULL;

COMMIT;
