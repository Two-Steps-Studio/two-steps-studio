-- Game reports: players report bugs and give feedback on TSS games; the
-- studio triages them in /admin/reports.
--
-- Two writers:
-- - the website (game page form): a signed-in player inserts through their
--   own session, so RLS below is the gate (own reporter_id, source 'web',
--   status 'new', no discord_id, Games island projects only) and the
--   trigger limits it to 5 reports per person per hour;
-- - the Discord bot: inserts with the service role (source 'discord',
--   discord_id set, reporter_id when the account is linked). Keep the
--   columns as they are, the bot writes them by name.
--
-- Readers: the reporter (own rows), the project's owners and editors (read
-- and change status), and staff through /api/admin/game-reports with the
-- service role after the same MODERATOR check as /api/moderation (there is
-- no staff check inside the database). Only status is updatable.
--
-- No notification to project owners yet: notifications.kind is a closed
-- CHECK list read by the notifications page, so it needs its own change.
--
-- Requires secure-profile-identity.sql and add-projects.sql.
-- Run once in the Supabase SQL Editor; it is one transaction.

BEGIN;

CREATE TABLE IF NOT EXISTS public.game_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  reporter_id text REFERENCES public.profiles(id) ON DELETE SET NULL,
  discord_id text,
  kind text NOT NULL CHECK (kind IN ('bug', 'feedback')),
  body text NOT NULL CHECK (char_length(body) BETWEEN 10 AND 2000),
  version text CHECK (version IS NULL OR char_length(version) <= 50),
  platform text CHECK (platform IS NULL OR platform IN ('pc', 'linux', 'mac', 'android', 'ios', 'other')),
  screenshot_url text,
  source text NOT NULL CHECK (source IN ('web', 'discord')),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'fixed', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_reports_queue_idx
  ON public.game_reports (project_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS game_reports_reporter_idx
  ON public.game_reports (reporter_id, created_at DESC) WHERE reporter_id IS NOT NULL;

-- updated_at for everyone; for the browser roles also server-side
-- created_at and the rate limit (5 per person per hour). Not SECURITY
-- DEFINER: the count only needs the caller's own rows, which RLS shows.
CREATE OR REPLACE FUNCTION public.game_reports_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  IF TG_OP = 'INSERT' AND current_user IN ('anon', 'authenticated') THEN
    NEW.created_at := now();
    IF (SELECT count(*) FROM public.game_reports r
        WHERE r.reporter_id = NEW.reporter_id
          AND r.created_at > now() - interval '1 hour') >= 5 THEN
      RAISE EXCEPTION 'Rate limit: at most 5 game reports per hour' USING ERRCODE = '54000';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS game_reports_before_write ON public.game_reports;
CREATE TRIGGER game_reports_before_write BEFORE INSERT OR UPDATE ON public.game_reports
  FOR EACH ROW EXECUTE FUNCTION public.game_reports_before_write();

-- What the browser may write at all. No screenshot_url: the site has no
-- upload for it, and a free link would land in front of staff.
REVOKE ALL ON public.game_reports FROM anon, authenticated;
GRANT SELECT ON public.game_reports TO authenticated;
GRANT INSERT (project_id, reporter_id, kind, body, version, platform, source)
  ON public.game_reports TO authenticated;
GRANT UPDATE (status) ON public.game_reports TO authenticated;
ALTER TABLE public.game_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Game reports - create" ON public.game_reports;
CREATE POLICY "Game reports - create" ON public.game_reports
  FOR INSERT TO authenticated
  WITH CHECK (
    reporter_id = public.auth_discord_id()
    AND source = 'web'
    AND status = 'new'
    AND discord_id IS NULL
    -- Runs under the caller's projects RLS too: a game they can see.
    AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.island = 'games')
  );

DROP POLICY IF EXISTS "Game reports - read" ON public.game_reports;
CREATE POLICY "Game reports - read" ON public.game_reports
  FOR SELECT TO authenticated
  USING (
    reporter_id = public.auth_discord_id()
    OR public.project_role(project_id) IN ('owner', 'editor')
  );

DROP POLICY IF EXISTS "Game reports - project triage" ON public.game_reports;
CREATE POLICY "Game reports - project triage" ON public.game_reports
  FOR UPDATE TO authenticated
  USING (public.project_role(project_id) IN ('owner', 'editor'))
  WITH CHECK (public.project_role(project_id) IN ('owner', 'editor'));

COMMIT;
