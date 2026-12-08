-- Community: posts, comments, reactions, follows and reports.
--
-- Decisions it follows (plan 2026-12-08):
-- (8) A signed-in user publishes at once; moderation happens after
--     reports. Publishing rate limits live here, in the database, so no
--     client can skip them. A post or comment that 3 different people
--     report is hidden until a moderator looks at it.
-- (9) No forum and no chat: a post is a short update (optionally about a
--     project), with flat comments under it.
--
-- Moderation (hide, restore, close a report) goes through the website's
-- /api/moderation routes with the service role, after the same role check
-- as the rest of the admin panel (auth-helpers.ts: Owner Discord role,
-- settings.isAdmin, user_roles). The browser roles can never write
-- hidden_at.
--
-- Requires secure-profile-identity.sql and add-projects.sql.
-- Run once in the Supabase SQL Editor; it is one transaction.

BEGIN;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 5000),
  image_url text CHECK (image_url IS NULL OR image_url ~ '^https://'),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  hidden_at timestamptz,
  hidden_reason text CHECK (hidden_reason IN ('reports', 'moderator'))
);
CREATE INDEX IF NOT EXISTS posts_created_idx ON public.posts (created_at DESC);
CREATE INDEX IF NOT EXISTS posts_author_idx ON public.posts (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS posts_project_idx ON public.posts (project_id, created_at DESC)
  WHERE project_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.post_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  author_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  hidden_at timestamptz,
  hidden_reason text CHECK (hidden_reason IN ('reports', 'moderator'))
);
CREATE INDEX IF NOT EXISTS post_comments_post_idx ON public.post_comments (post_id, created_at);
CREATE INDEX IF NOT EXISTS post_comments_author_idx ON public.post_comments (author_id, created_at DESC);

-- A fixed set, so reactions stay comparable and cheap to count.
CREATE TABLE IF NOT EXISTS public.post_reactions (
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  profile_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('heart', 'fire', 'star', 'laugh')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, profile_id, kind)
);
CREATE INDEX IF NOT EXISTS post_reactions_profile_idx ON public.post_reactions (profile_id);

-- Follow a person or a project: exactly one target per row.
CREATE TABLE IF NOT EXISTS public.follows (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  follower_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  profile_id text REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((profile_id IS NULL) <> (project_id IS NULL)),
  CHECK (profile_id IS DISTINCT FROM follower_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS follows_profile_uq ON public.follows (follower_id, profile_id)
  WHERE profile_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS follows_project_uq ON public.follows (follower_id, project_id)
  WHERE project_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS follows_profile_idx ON public.follows (profile_id) WHERE profile_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS follows_project_idx ON public.follows (project_id) WHERE project_id IS NOT NULL;

-- target_id is text so one queue holds every kind of target; reports are
-- kept after the target is deleted (that is part of the record).
CREATE TABLE IF NOT EXISTS public.reports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reporter_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('post', 'comment', 'project', 'profile')),
  target_id text NOT NULL CHECK (char_length(target_id) BETWEEN 1 AND 64),
  reason text NOT NULL CHECK (reason IN ('spam', 'abuse', 'nsfw', 'other')),
  note text CHECK (note IS NULL OR char_length(note) <= 500),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  closed_by text REFERENCES public.profiles(id) ON DELETE SET NULL
);
-- One open report per person per target.
CREATE UNIQUE INDEX IF NOT EXISTS reports_open_uq ON public.reports (reporter_id, target_type, target_id)
  WHERE status = 'open';
CREATE INDEX IF NOT EXISTS reports_queue_idx ON public.reports (status, created_at);
CREATE INDEX IF NOT EXISTS reports_target_idx ON public.reports (target_type, target_id);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Shared by every community table: for the browser roles, the author is
-- always the caller, timestamps come from the server, moderation fields
-- stay untouched, and the per-person rate limit (decision 8) applies.
-- TG_ARGV: [0] author column, [1] max rows, [2] window.
-- Not SECURITY DEFINER: current_user must stay the caller's role. The rate
-- count only needs the caller's own rows, which RLS lets them read.
CREATE OR REPLACE FUNCTION public.community_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  me text;
  recent int;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  me := public.auth_discord_id();
  IF me IS NULL THEN
    RAISE EXCEPTION 'This needs a Discord-linked account' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Only posts and comments are updatable (body / image_url grants).
    NEW.created_at := OLD.created_at;
    NEW.hidden_at := OLD.hidden_at;
    NEW.hidden_reason := OLD.hidden_reason;
    NEW.edited_at := now();
    RETURN NEW;
  END IF;

  NEW := jsonb_populate_record(NEW,
    jsonb_build_object(TG_ARGV[0], me, 'created_at', now()));

  EXECUTE format(
    'SELECT count(*) FROM %I.%I WHERE %I = $1 AND created_at > now() - $2::interval',
    TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_ARGV[0])
    INTO recent USING me, TG_ARGV[2];
  IF recent >= TG_ARGV[1]::int THEN
    RAISE EXCEPTION 'Rate limit: at most % per %', TG_ARGV[1], TG_ARGV[2]
      USING ERRCODE = '54000';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS posts_before_write ON public.posts;
CREATE TRIGGER posts_before_write BEFORE INSERT OR UPDATE ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.community_before_write('author_id', '10', '1 hour');

DROP TRIGGER IF EXISTS post_comments_before_write ON public.post_comments;
CREATE TRIGGER post_comments_before_write BEFORE INSERT OR UPDATE ON public.post_comments
  FOR EACH ROW EXECUTE FUNCTION public.community_before_write('author_id', '60', '1 hour');

DROP TRIGGER IF EXISTS post_reactions_before_write ON public.post_reactions;
CREATE TRIGGER post_reactions_before_write BEFORE INSERT ON public.post_reactions
  FOR EACH ROW EXECUTE FUNCTION public.community_before_write('profile_id', '300', '1 hour');

DROP TRIGGER IF EXISTS follows_before_write ON public.follows;
CREATE TRIGGER follows_before_write BEFORE INSERT ON public.follows
  FOR EACH ROW EXECUTE FUNCTION public.community_before_write('follower_id', '200', '1 day');

DROP TRIGGER IF EXISTS reports_before_write ON public.reports;
CREATE TRIGGER reports_before_write BEFORE INSERT ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.community_before_write('reporter_id', '20', '1 day');

-- 3 different people reporting the same post or comment hides it until a
-- moderator decides. Runs as definer: the reporter cannot write hidden_at.
CREATE OR REPLACE FUNCTION public.reports_after_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.target_type NOT IN ('post', 'comment') THEN
    RETURN NULL;
  END IF;
  IF (SELECT count(DISTINCT r.reporter_id) FROM public.reports r
      WHERE r.target_type = NEW.target_type AND r.target_id = NEW.target_id
        AND r.status = 'open') < 3 THEN
    RETURN NULL;
  END IF;
  IF NEW.target_type = 'post' THEN
    UPDATE public.posts SET hidden_at = now(), hidden_reason = 'reports'
      WHERE id::text = NEW.target_id AND hidden_at IS NULL;
  ELSE
    UPDATE public.post_comments SET hidden_at = now(), hidden_reason = 'reports'
      WHERE id::text = NEW.target_id AND hidden_at IS NULL;
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.reports_after_insert() FROM PUBLIC;

DROP TRIGGER IF EXISTS reports_after_insert ON public.reports;
CREATE TRIGGER reports_after_insert AFTER INSERT ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.reports_after_insert();

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

GRANT SELECT ON public.posts, public.post_comments, public.post_reactions, public.follows
  TO anon, authenticated;
GRANT INSERT (project_id, body, image_url) ON public.posts TO authenticated;
GRANT UPDATE (body, image_url) ON public.posts TO authenticated;
GRANT DELETE ON public.posts TO authenticated;
GRANT INSERT (post_id, body) ON public.post_comments TO authenticated;
GRANT UPDATE (body) ON public.post_comments TO authenticated;
GRANT DELETE ON public.post_comments TO authenticated;
GRANT INSERT (post_id, kind) ON public.post_reactions TO authenticated;
GRANT DELETE ON public.post_reactions TO authenticated;
GRANT INSERT (profile_id, project_id) ON public.follows TO authenticated;
GRANT DELETE ON public.follows TO authenticated;
GRANT SELECT ON public.reports TO authenticated;
GRANT INSERT (target_type, target_id, reason, note) ON public.reports TO authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- A post is readable when it is not hidden (its author still sees it) and,
-- if it is about a project, that project is readable (projects RLS).
DROP POLICY IF EXISTS "Posts - read" ON public.posts;
CREATE POLICY "Posts - read" ON public.posts
  FOR SELECT TO anon, authenticated
  USING (
    (hidden_at IS NULL OR author_id = public.auth_discord_id())
    AND (project_id IS NULL
         OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id))
  );

-- Posting about a project is for its members only.
DROP POLICY IF EXISTS "Posts - create" ON public.posts;
CREATE POLICY "Posts - create" ON public.posts
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = public.auth_discord_id()
    AND (project_id IS NULL OR public.project_role(project_id) IS NOT NULL)
  );

DROP POLICY IF EXISTS "Posts - edit own" ON public.posts;
CREATE POLICY "Posts - edit own" ON public.posts
  FOR UPDATE TO authenticated
  USING (author_id = public.auth_discord_id())
  WITH CHECK (author_id = public.auth_discord_id());

DROP POLICY IF EXISTS "Posts - delete own" ON public.posts;
CREATE POLICY "Posts - delete own" ON public.posts
  FOR DELETE TO authenticated
  USING (author_id = public.auth_discord_id());

-- Comments follow their post: no post visible, no comments visible.
DROP POLICY IF EXISTS "Comments - read" ON public.post_comments;
CREATE POLICY "Comments - read" ON public.post_comments
  FOR SELECT TO anon, authenticated
  USING (
    (hidden_at IS NULL OR author_id = public.auth_discord_id())
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id)
  );

DROP POLICY IF EXISTS "Comments - create" ON public.post_comments;
CREATE POLICY "Comments - create" ON public.post_comments
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = public.auth_discord_id()
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.hidden_at IS NULL)
  );

DROP POLICY IF EXISTS "Comments - edit own" ON public.post_comments;
CREATE POLICY "Comments - edit own" ON public.post_comments
  FOR UPDATE TO authenticated
  USING (author_id = public.auth_discord_id())
  WITH CHECK (author_id = public.auth_discord_id());

-- The author removes their comment; the post's author may remove any
-- comment under their own post.
DROP POLICY IF EXISTS "Comments - delete" ON public.post_comments;
CREATE POLICY "Comments - delete" ON public.post_comments
  FOR DELETE TO authenticated
  USING (
    author_id = public.auth_discord_id()
    OR EXISTS (SELECT 1 FROM public.posts p
               WHERE p.id = post_id AND p.author_id = public.auth_discord_id())
  );

DROP POLICY IF EXISTS "Reactions - read" ON public.post_reactions;
CREATE POLICY "Reactions - read" ON public.post_reactions
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id));

DROP POLICY IF EXISTS "Reactions - add own" ON public.post_reactions;
CREATE POLICY "Reactions - add own" ON public.post_reactions
  FOR INSERT TO authenticated
  WITH CHECK (
    profile_id = public.auth_discord_id()
    AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.hidden_at IS NULL)
  );

DROP POLICY IF EXISTS "Reactions - remove own" ON public.post_reactions;
CREATE POLICY "Reactions - remove own" ON public.post_reactions
  FOR DELETE TO authenticated
  USING (profile_id = public.auth_discord_id());

-- Who follows whom is public (follower counts, "followed by" lists), as on
-- most social sites. Following a project needs it to be readable.
DROP POLICY IF EXISTS "Follows - read" ON public.follows;
CREATE POLICY "Follows - read" ON public.follows
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Follows - add own" ON public.follows;
CREATE POLICY "Follows - add own" ON public.follows
  FOR INSERT TO authenticated
  WITH CHECK (
    follower_id = public.auth_discord_id()
    AND (project_id IS NULL
         OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id))
  );

DROP POLICY IF EXISTS "Follows - remove own" ON public.follows;
CREATE POLICY "Follows - remove own" ON public.follows
  FOR DELETE TO authenticated
  USING (follower_id = public.auth_discord_id());

-- A reporter sees their own reports; the queue is read by moderators
-- through the service role.
DROP POLICY IF EXISTS "Reports - read own" ON public.reports;
CREATE POLICY "Reports - read own" ON public.reports
  FOR SELECT TO authenticated
  USING (reporter_id = public.auth_discord_id());

DROP POLICY IF EXISTS "Reports - create" ON public.reports;
CREATE POLICY "Reports - create" ON public.reports
  FOR INSERT TO authenticated
  WITH CHECK (reporter_id = public.auth_discord_id() AND status = 'open');

COMMIT;
