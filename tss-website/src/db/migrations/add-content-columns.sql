-- Small column additions the site code waits for:
--   achievements.name_en / description_en - English names on /en (falls
--     back to the Polish name when empty);
--   beat_sales.buyer_email - who bought a licence, for support and resending
--     the licence mail;
--   projects.github_repo - "owner/name" of the repository whose releases
--     and commits show as the project's devlog.
-- ALTER TABLE IF EXISTS: achievements and beat_sales come from older
-- migrations outside this bundle.
-- HOW TO APPLY: part of src/db/rebuild-all.sql; safe to run repeatedly.

BEGIN;

ALTER TABLE IF EXISTS public.achievements
  ADD COLUMN IF NOT EXISTS name_en varchar(100),
  ADD COLUMN IF NOT EXISTS description_en text;

ALTER TABLE IF EXISTS public.beat_sales
  ADD COLUMN IF NOT EXISTS buyer_email text;
-- Buyer e-mails are personal data: only the server (service role, which
-- writes the rows from the Stripe webhook) reads this table.
ALTER TABLE IF EXISTS public.beat_sales ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF to_regclass('public.beat_sales') IS NOT NULL THEN
    REVOKE ALL ON public.beat_sales FROM anon, authenticated;
  END IF;
END $$;

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS github_repo text;
ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_github_repo_format,
  ADD CONSTRAINT projects_github_repo_format
    CHECK (github_repo IS NULL OR github_repo ~ '^[A-Za-z0-9-]{1,39}/[A-Za-z0-9._-]{1,100}$');
GRANT INSERT (github_repo), UPDATE (github_repo) ON public.projects TO authenticated;

COMMIT;
