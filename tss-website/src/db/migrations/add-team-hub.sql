-- Team hub: the private workspace of the studio's departments (the islands)
-- and its companies (Guidon, ZEANO) on /team. Decided 2026-12-09: only team
-- members see it; talks stay on Discord (decision 9), tasks stay in Guidon,
-- so a team keeps links to both plus its people and meetings.
--
-- Writers:
-- - teams and team_members: staff only, from /admin/teams through the
--   service role after the ADMIN check in /api/admin/teams. No browser
--   grants for writing them.
-- - team_meetings: any member of the team plans a meeting as themselves;
--   the author or a team lead edits and removes it.
-- Readers: members of the team, for all three tables.
--
-- Requires secure-profile-identity.sql (auth_discord_id()).
-- Run once in the Supabase SQL Editor; it is one transaction.

BEGIN;

CREATE TABLE IF NOT EXISTS public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{2,40}$'),
  kind text NOT NULL CHECK (kind IN ('department', 'company')),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  description text CHECK (description IS NULL OR char_length(description) <= 500),
  -- Colour of the department's island; NULL for the companies.
  island text CHECK (island IS NULL OR island IN ('studio', 'games', 'records', 'films', 'dev')),
  discord_url text CHECK (discord_url IS NULL OR discord_url ~ '^https://(discord\.com|discord\.gg)/'),
  guidon_url text CHECK (guidon_url IS NULL OR guidon_url ~ '^https://'),
  sort smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.team_members (
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  profile_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('lead', 'member')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, profile_id)
);
CREATE INDEX IF NOT EXISTS team_members_profile_idx ON public.team_members (profile_id);

CREATE TABLE IF NOT EXISTS public.team_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  created_by text REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  agenda text CHECK (agenda IS NULL OR char_length(agenda) <= 2000),
  starts_at timestamptz NOT NULL,
  duration_min smallint NOT NULL DEFAULT 60 CHECK (duration_min BETWEEN 5 AND 480),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS team_meetings_team_idx ON public.team_meetings (team_id, starts_at);

-- SECURITY DEFINER so the policies of all three tables can ask about
-- membership without recursing into team_members' own RLS.
CREATE OR REPLACE FUNCTION public.team_role(p_team uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT m.role FROM public.team_members m
  WHERE m.team_id = p_team AND m.profile_id = public.auth_discord_id()
$$;
REVOKE ALL ON FUNCTION public.team_role(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.team_role(uuid) TO authenticated;

REVOKE ALL ON public.teams, public.team_members, public.team_meetings FROM anon, authenticated;
GRANT SELECT ON public.teams, public.team_members, public.team_meetings TO authenticated;
GRANT INSERT (team_id, created_by, title, agenda, starts_at, duration_min) ON public.team_meetings TO authenticated;
GRANT UPDATE (title, agenda, starts_at, duration_min) ON public.team_meetings TO authenticated;
GRANT DELETE ON public.team_meetings TO authenticated;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_meetings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Teams - members read" ON public.teams;
CREATE POLICY "Teams - members read" ON public.teams
  FOR SELECT TO authenticated USING (public.team_role(id) IS NOT NULL);

DROP POLICY IF EXISTS "Team members - members read" ON public.team_members;
CREATE POLICY "Team members - members read" ON public.team_members
  FOR SELECT TO authenticated USING (public.team_role(team_id) IS NOT NULL);

DROP POLICY IF EXISTS "Team meetings - members read" ON public.team_meetings;
CREATE POLICY "Team meetings - members read" ON public.team_meetings
  FOR SELECT TO authenticated USING (public.team_role(team_id) IS NOT NULL);

DROP POLICY IF EXISTS "Team meetings - members plan" ON public.team_meetings;
CREATE POLICY "Team meetings - members plan" ON public.team_meetings
  FOR INSERT TO authenticated
  WITH CHECK (created_by = public.auth_discord_id() AND public.team_role(team_id) IS NOT NULL);

DROP POLICY IF EXISTS "Team meetings - author or lead edit" ON public.team_meetings;
CREATE POLICY "Team meetings - author or lead edit" ON public.team_meetings
  FOR UPDATE TO authenticated
  USING (created_by = public.auth_discord_id() OR public.team_role(team_id) = 'lead')
  WITH CHECK (public.team_role(team_id) IS NOT NULL);

DROP POLICY IF EXISTS "Team meetings - author or lead remove" ON public.team_meetings;
CREATE POLICY "Team meetings - author or lead remove" ON public.team_meetings
  FOR DELETE TO authenticated
  USING (created_by = public.auth_discord_id() OR public.team_role(team_id) = 'lead');

-- The five departments and two companies; staff add people in /admin/teams.
INSERT INTO public.teams (slug, kind, name, island, sort) VALUES
  ('studio', 'department', 'Studio', 'studio', 10),
  ('games', 'department', 'Games', 'games', 20),
  ('records', 'department', 'Records', 'records', 30),
  ('films', 'department', 'Films', 'films', 40),
  ('dev', 'department', 'Dev', 'dev', 50),
  ('guidon', 'company', 'Guidon', NULL, 60),
  ('zeano', 'company', 'ZEANO', NULL, 70)
ON CONFLICT (slug) DO NOTHING;

COMMIT;
