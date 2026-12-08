-- Projects: one umbrella table for everything shown on the islands
-- (decisions 2026-12-08: 2, 5, 6, 8, 15).
--
-- - projects       : one row per game / album / podcast / tool / community
--                    project. Lives on one island (studio, dev, games,
--                    records) and is served at /<island>/<slug>.
-- - project_members: many authors from day one. Roles owner / editor,
--                    invitations accepted through accept_project_invite().
-- - games, music_tracks, podcast_series get project_id (the existing tables
--   stay, they are not merged). Existing games are backfilled into projects.
--
-- Requires secure-profile-identity.sql (public.auth_discord_id()) to be run
-- first. Run the whole file once in the Supabase SQL Editor; it is one
-- transaction.

BEGIN;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Global, not per island: a project can move to another island and keep
  -- its address under the new island.
  slug text NOT NULL UNIQUE,
  island text NOT NULL CHECK (island IN ('studio', 'dev', 'games', 'records')),
  status text NOT NULL DEFAULT 'concept'
    CHECK (status IN ('concept', 'development', 'released', 'archived')),
  -- original / partnership / experiment are TSS projects, community belongs
  -- to users. Only the service role (admin) sets anything but community.
  relation text NOT NULL DEFAULT 'community'
    CHECK (relation IN ('original', 'partnership', 'community', 'experiment')),
  -- unlisted: reachable by link, left out of lists and the sitemap.
  visibility text NOT NULL DEFAULT 'public'
    CHECK (visibility IN ('public', 'unlisted', 'private')),
  -- PL is required, EN optional: /en shows PL with a marker when EN is empty.
  title_pl text NOT NULL CHECK (char_length(title_pl) BETWEEN 1 AND 120),
  title_en text CHECK (title_en IS NULL OR char_length(title_en) BETWEEN 1 AND 120),
  summary_pl text CHECK (summary_pl IS NULL OR char_length(summary_pl) <= 300),
  summary_en text CHECK (summary_en IS NULL OR char_length(summary_en) <= 300),
  body_pl text CHECK (body_pl IS NULL OR char_length(body_pl) <= 20000),
  body_en text CHECK (body_en IS NULL OR char_length(body_en) <= 20000),
  cover_url text CHECK (cover_url IS NULL OR cover_url ~ '^https://'),
  featured boolean NOT NULL DEFAULT false,
  -- Discord id (profiles.id) of whoever created it; NULL for TSS projects
  -- added by the service role.
  created_by text REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Lowercase words joined by single dashes, and never a name the island
  -- pages already use (keep in step with RESERVED_SLUGS in lib/projects.ts).
  CONSTRAINT projects_slug_format CHECK (
    slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) <= 80
  ),
  CONSTRAINT projects_slug_not_reserved CHECK (
    slug NOT IN ('about', 'shop', 'library', 'music', 'podcasts', 'beats',
                 'game', 'games', 'recruitment', 'services', 'tools', 'new')
  )
);

CREATE INDEX IF NOT EXISTS projects_island_idx
  ON public.projects (island, featured DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS projects_created_by_idx ON public.projects (created_by);

CREATE TABLE IF NOT EXISTS public.project_members (
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  profile_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'editor' CHECK (role IN ('owner', 'editor')),
  status text NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active')),
  invited_by text REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, profile_id)
);

CREATE INDEX IF NOT EXISTS project_members_profile_idx
  ON public.project_members (profile_id);

-- Existing content tables point at their project. ON DELETE SET NULL: a
-- deleted project never takes a game (and its purchases) with it.
ALTER TABLE public.games
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL;
ALTER TABLE public.music_tracks
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL;
ALTER TABLE public.podcast_series
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS games_project_id_idx ON public.games (project_id);
CREATE INDEX IF NOT EXISTS music_tracks_project_id_idx ON public.music_tracks (project_id);
CREATE INDEX IF NOT EXISTS podcast_series_project_id_idx ON public.podcast_series (project_id);

-- ---------------------------------------------------------------------------
-- Helpers (SECURITY DEFINER so policies on projects and project_members can
-- ask about membership without recursing into each other's RLS)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.project_role(p_project uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT m.role
  FROM public.project_members m
  WHERE m.project_id = p_project
    AND m.profile_id = public.auth_discord_id()
    AND m.status = 'active'
$$;

REVOKE ALL ON FUNCTION public.project_role(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.project_role(uuid) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- updated_at, and the fields a member may not change (relation, featured,
-- created_by) are reset for anyone but the service role. Column grants
-- below already stop them; this keeps it true even if grants drift.
CREATE OR REPLACE FUNCTION public.projects_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  -- The browser roles only: the service role, the SQL Editor and the
  -- backfill below keep what they write.
  IF current_user IN ('anon', 'authenticated') THEN
    IF TG_OP = 'INSERT' THEN
      NEW.relation := 'community';
      NEW.featured := false;
      NEW.created_by := public.auth_discord_id();
      NEW.created_at := now();
      IF NEW.created_by IS NULL THEN
        RAISE EXCEPTION 'A project needs a Discord-linked account'
          USING ERRCODE = '42501';
      END IF;
      -- Publishing rate limit lives in the database (decision 8): at most
      -- 5 new projects per person per 24 hours.
      IF (SELECT count(*) FROM public.projects p
          WHERE p.created_by = NEW.created_by
            AND p.created_at > now() - interval '24 hours') >= 5 THEN
        RAISE EXCEPTION 'Too many new projects, try again tomorrow'
          USING ERRCODE = '54000';
      END IF;
    ELSE
      NEW.relation := OLD.relation;
      NEW.featured := OLD.featured;
      NEW.created_by := OLD.created_by;
      NEW.created_at := OLD.created_at;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS projects_before_write ON public.projects;
CREATE TRIGGER projects_before_write
  BEFORE INSERT OR UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.projects_before_write();

-- The creator becomes the first owner.
CREATE OR REPLACE FUNCTION public.projects_after_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.created_by IS NOT NULL THEN
    INSERT INTO public.project_members (project_id, profile_id, role, status)
    VALUES (NEW.id, NEW.created_by, 'owner', 'active')
    ON CONFLICT (project_id, profile_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS projects_after_insert ON public.projects;
CREATE TRIGGER projects_after_insert
  AFTER INSERT ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.projects_after_insert();

-- A user project never loses its last active owner (they can delete the
-- project instead). Cascading deletes of the project itself pass.
CREATE OR REPLACE FUNCTION public.project_members_keep_owner()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.role = 'owner' AND OLD.status = 'active'
     AND EXISTS (SELECT 1 FROM public.projects p WHERE p.id = OLD.project_id)
     AND NOT EXISTS (
       SELECT 1 FROM public.project_members m
       WHERE m.project_id = OLD.project_id
         AND m.profile_id <> OLD.profile_id
         AND m.role = 'owner' AND m.status = 'active'
     ) THEN
    RAISE EXCEPTION 'A project needs at least one owner' USING ERRCODE = '23514';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS project_members_keep_owner ON public.project_members;
CREATE TRIGGER project_members_keep_owner
  BEFORE DELETE ON public.project_members
  FOR EACH ROW EXECUTE FUNCTION public.project_members_keep_owner();

-- ---------------------------------------------------------------------------
-- Accepting an invitation. A function, not an UPDATE grant: with UPDATE on
-- (status, role) an invitee could accept and make themselves owner.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.accept_project_invite(p_project uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH accepted AS (
    UPDATE public.project_members m
    SET status = 'active'
    WHERE m.project_id = p_project
      AND m.profile_id = public.auth_discord_id()
      AND m.status = 'invited'
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM accepted)
$$;

REVOKE ALL ON FUNCTION public.accept_project_invite(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.accept_project_invite(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- Grants (column-level: what the browser may write at all)
-- ---------------------------------------------------------------------------

REVOKE ALL ON public.projects FROM anon, authenticated;
GRANT SELECT ON public.projects TO anon, authenticated;
GRANT INSERT (slug, island, status, visibility, title_pl, title_en,
              summary_pl, summary_en, body_pl, body_en, cover_url)
  ON public.projects TO authenticated;
GRANT UPDATE (slug, island, status, visibility, title_pl, title_en,
              summary_pl, summary_en, body_pl, body_en, cover_url)
  ON public.projects TO authenticated;
GRANT DELETE ON public.projects TO authenticated;

REVOKE ALL ON public.project_members FROM anon, authenticated;
GRANT SELECT ON public.project_members TO anon, authenticated;
GRANT INSERT (project_id, profile_id, role) ON public.project_members TO authenticated;
GRANT DELETE ON public.project_members TO authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Projects - read" ON public.projects;
CREATE POLICY "Projects - read" ON public.projects
  FOR SELECT TO anon, authenticated
  -- created_by: INSERT ... RETURNING checks this policy before the AFTER
  -- trigger has made the creator a member, so a new private project would
  -- otherwise be refused right after it is written.
  USING (
    visibility IN ('public', 'unlisted')
    OR public.project_role(id) IS NOT NULL
    OR created_by = public.auth_discord_id()
  );

DROP POLICY IF EXISTS "Projects - create community" ON public.projects;
CREATE POLICY "Projects - create community" ON public.projects
  FOR INSERT TO authenticated
  WITH CHECK (relation = 'community' AND created_by = public.auth_discord_id());

DROP POLICY IF EXISTS "Projects - members edit" ON public.projects;
CREATE POLICY "Projects - members edit" ON public.projects
  FOR UPDATE TO authenticated
  USING (public.project_role(id) IN ('owner', 'editor'))
  WITH CHECK (public.project_role(id) IN ('owner', 'editor'));

DROP POLICY IF EXISTS "Projects - owners delete" ON public.projects;
CREATE POLICY "Projects - owners delete" ON public.projects
  FOR DELETE TO authenticated
  USING (public.project_role(id) = 'owner');

-- Active members of a readable project are public (author list); an
-- invitation is visible to the invitee and the project's members.
DROP POLICY IF EXISTS "Project members - read" ON public.project_members;
CREATE POLICY "Project members - read" ON public.project_members
  FOR SELECT TO anon, authenticated
  USING (
    (status = 'active' AND EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_id
        AND (p.visibility IN ('public', 'unlisted') OR public.project_role(p.id) IS NOT NULL)
    ))
    OR profile_id = public.auth_discord_id()
    OR public.project_role(project_id) IS NOT NULL
  );

-- Owners invite. status / invited_by are not granted, so every new row is
-- an 'invited' row the invitee still has to accept.
DROP POLICY IF EXISTS "Project members - owners invite" ON public.project_members;
CREATE POLICY "Project members - owners invite" ON public.project_members
  FOR INSERT TO authenticated
  WITH CHECK (public.project_role(project_id) = 'owner');

-- Owners remove anyone; anyone leaves or declines on their own.
DROP POLICY IF EXISTS "Project members - remove" ON public.project_members;
CREATE POLICY "Project members - remove" ON public.project_members
  FOR DELETE TO authenticated
  USING (
    public.project_role(project_id) = 'owner'
    OR profile_id = public.auth_discord_id()
  );

-- invited_by is filled in by the database, never by the browser.
CREATE OR REPLACE FUNCTION public.project_members_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- The browser roles only: the service role, the SQL Editor and the
  -- backfill below keep what they write.
  IF current_user IN ('anon', 'authenticated') THEN
    NEW.status := 'invited';
    NEW.invited_by := public.auth_discord_id();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS project_members_before_insert ON public.project_members;
CREATE TRIGGER project_members_before_insert
  BEFORE INSERT ON public.project_members
  FOR EACH ROW EXECUTE FUNCTION public.project_members_before_insert();

-- ---------------------------------------------------------------------------
-- Backfill: every existing game becomes a TSS project on the Games island.
-- Re-running skips games that already have a project.
-- ---------------------------------------------------------------------------

WITH src AS (
  SELECT
    g.id,
    g.title,
    g.short_description,
    g.full_description,
    COALESCE(g.banner_url, g.thumbnail_url) AS cover,
    g.featured,
    g.created_at,
    CASE g.status::text
      WHEN 'published' THEN 'released'
      WHEN 'archived' THEN 'archived'
      ELSE 'development'
    END AS status,
    CASE
      WHEN g.status::text = 'draft' THEN 'private'
      WHEN g.visibility::text IN ('public', 'unlisted', 'private') THEN g.visibility::text
      ELSE 'private'
    END AS visibility,
    NULLIF(trim(both '-' FROM regexp_replace(
      lower(translate(g.title, 'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ', 'acelnoszzACELNOSZZ')),
      '[^a-z0-9]+', '-', 'g')), '') AS base_slug
  FROM public.games g
  WHERE g.project_id IS NULL
),
slugged AS (
  SELECT src.*,
    -- Reserved, empty or already taken -> "<slug>-<game id>".
    CASE
      WHEN base_slug IS NULL THEN 'game-' || id
      WHEN base_slug IN ('about', 'shop', 'library', 'music', 'podcasts', 'beats',
                         'game', 'games', 'recruitment', 'services', 'tools', 'new')
        OR EXISTS (SELECT 1 FROM public.projects p WHERE p.slug = base_slug)
        OR count(*) OVER (PARTITION BY base_slug) > 1
        THEN left(base_slug, 70) || '-' || id
      ELSE left(base_slug, 80)
    END AS slug
  FROM src
),
inserted AS (
  INSERT INTO public.projects
    (slug, island, status, relation, visibility, title_pl, summary_pl, body_pl,
     cover_url, featured, created_at)
  SELECT
    trim(both '-' FROM s.slug), 'games', s.status, 'original', s.visibility,
    left(s.title, 120), left(s.short_description, 300), left(s.full_description, 20000),
    CASE WHEN s.cover ~ '^https://' THEN s.cover END,
    COALESCE(s.featured, false), COALESCE(s.created_at, now())
  FROM slugged s
  RETURNING id, slug
)
UPDATE public.games g
SET project_id = i.id
FROM inserted i, slugged s
WHERE trim(both '-' FROM s.slug) = i.slug AND g.id = s.id;

COMMIT;
