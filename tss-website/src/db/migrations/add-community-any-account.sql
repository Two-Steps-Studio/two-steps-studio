-- Community for every account, not only the ones made with Discord
-- (kenic, 2026-12-28): a Google or e-mail account can post, comment, react,
-- report and follow, and reads its own notifications.
--
-- Projects, game reports and teams still need a Discord account.
--
-- Against spam, because such an account is easier to make than a Discord one:
-- - the e-mail address has to be confirmed (Google confirms its own),
-- - for its first 24 hours it gets a fifth of the usual rate limits,
-- - its reports reach the moderators, but do not count towards hiding a post
--   automatically (3 throwaway accounts could otherwise hide anyone).
--
-- Requires add-community.sql and add-notifications.sql, and has to run after
-- them. Run once in the Supabase SQL Editor; it is one transaction.

BEGIN;

-- profiles.id of the caller: the Discord id, or the auth id for an account
-- without Discord and with a confirmed e-mail address. NULL for a guest.
-- The website computes the same in src/lib/profile-id.ts.
CREATE OR REPLACE FUNCTION public.auth_profile_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce(
    public.auth_discord_id(),
    (SELECT u.id::text FROM auth.users u
     WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL)
  )
$$;

-- An account without Discord made in the last 24 hours.
CREATE OR REPLACE FUNCTION public.auth_is_new_without_discord()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.auth_discord_id() IS NULL AND EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = auth.uid() AND u.created_at > now() - interval '24 hours')
$$;

-- Signing in with Google does not make a profiles row, and every community
-- table points at one. Only the first name is taken from the account: the
-- person did not agree to show the surname.
CREATE OR REPLACE FUNCTION public.ensure_own_profile()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  me text := public.auth_profile_id();
  name text;
BEGIN
  IF me IS NULL OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = me) THEN
    RETURN;
  END IF;
  SELECT coalesce(nullif(left(split_part(btrim(u.raw_user_meta_data ->> 'full_name'), ' ', 1), 30), ''), 'user')
    INTO name FROM auth.users u WHERE u.id = auth.uid();
  INSERT INTO public.profiles (id, username, xp, level) VALUES (me, name, 0, 1)
    ON CONFLICT DO NOTHING;
  -- The name is taken (profiles.username is unique).
  INSERT INTO public.profiles (id, username, xp, level)
    VALUES (me, name || '-' || left(md5(me), 6), 0, 1)
    ON CONFLICT DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.ensure_own_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ensure_own_profile() TO authenticated;

-- Same as in add-community.sql, for auth_profile_id(), with the profile row
-- and the lower limits for new accounts.
CREATE OR REPLACE FUNCTION public.community_before_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  me text;
  recent int;
  max_rows int;
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN
    RETURN NEW;
  END IF;
  me := public.auth_profile_id();
  IF me IS NULL THEN
    RAISE EXCEPTION 'This needs an account with a confirmed e-mail address' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Only posts and comments are updatable (body / image_url grants).
    NEW.created_at := OLD.created_at;
    NEW.hidden_at := OLD.hidden_at;
    NEW.hidden_reason := OLD.hidden_reason;
    NEW.edited_at := now();
    RETURN NEW;
  END IF;

  PERFORM public.ensure_own_profile();
  NEW := jsonb_populate_record(NEW,
    jsonb_build_object(TG_ARGV[0], me, 'created_at', now()));

  max_rows := TG_ARGV[1]::int;
  IF public.auth_is_new_without_discord() THEN
    max_rows := max_rows / 5;
  END IF;
  EXECUTE format(
    'SELECT count(*) FROM %I.%I WHERE %I = $1 AND created_at > now() - $2::interval',
    TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_ARGV[0])
    INTO recent USING me, TG_ARGV[2];
  IF recent >= max_rows THEN
    RAISE EXCEPTION 'Rate limit: at most % per %', max_rows, TG_ARGV[2]
      USING ERRCODE = '54000';
  END IF;
  RETURN NEW;
END;
$$;

-- Same as in add-community.sql, but only Discord accounts count: their
-- profile id is a number, the others' is a uuid.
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
        AND r.status = 'open' AND r.reporter_id ~ '^[0-9]+$') < 3 THEN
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

-- The policies of add-community.sql and add-notifications.sql with
-- auth_profile_id(). In a sub-select it runs once per query, not per row.
ALTER POLICY "Posts - read" ON public.posts USING (
  (hidden_at IS NULL OR author_id = (SELECT public.auth_profile_id()))
  AND (project_id IS NULL OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id))
);
ALTER POLICY "Posts - create" ON public.posts WITH CHECK (
  author_id = (SELECT public.auth_profile_id())
  AND (project_id IS NULL OR public.project_role(project_id) IS NOT NULL)
);
ALTER POLICY "Posts - edit own" ON public.posts
  USING (author_id = (SELECT public.auth_profile_id()))
  WITH CHECK (author_id = (SELECT public.auth_profile_id()));
ALTER POLICY "Posts - delete own" ON public.posts
  USING (author_id = (SELECT public.auth_profile_id()));

ALTER POLICY "Comments - read" ON public.post_comments USING (
  (hidden_at IS NULL OR author_id = (SELECT public.auth_profile_id()))
  AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id)
);
ALTER POLICY "Comments - create" ON public.post_comments WITH CHECK (
  author_id = (SELECT public.auth_profile_id())
  AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.hidden_at IS NULL)
);
ALTER POLICY "Comments - edit own" ON public.post_comments
  USING (author_id = (SELECT public.auth_profile_id()))
  WITH CHECK (author_id = (SELECT public.auth_profile_id()));
ALTER POLICY "Comments - delete" ON public.post_comments USING (
  author_id = (SELECT public.auth_profile_id())
  OR EXISTS (SELECT 1 FROM public.posts p
             WHERE p.id = post_id AND p.author_id = (SELECT public.auth_profile_id()))
);

ALTER POLICY "Reactions - add own" ON public.post_reactions WITH CHECK (
  profile_id = (SELECT public.auth_profile_id())
  AND EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_id AND p.hidden_at IS NULL)
);
ALTER POLICY "Reactions - remove own" ON public.post_reactions
  USING (profile_id = (SELECT public.auth_profile_id()));

ALTER POLICY "Follows - add own" ON public.follows WITH CHECK (
  follower_id = (SELECT public.auth_profile_id())
  AND (project_id IS NULL OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id))
);
ALTER POLICY "Follows - remove own" ON public.follows
  USING (follower_id = (SELECT public.auth_profile_id()));

ALTER POLICY "Reports - read own" ON public.reports
  USING (reporter_id = (SELECT public.auth_profile_id()));
ALTER POLICY "Reports - create" ON public.reports
  WITH CHECK (reporter_id = (SELECT public.auth_profile_id()) AND status = 'open');

ALTER POLICY "Notifications - own" ON public.notifications
  USING (recipient_id = (SELECT public.auth_profile_id()))
  WITH CHECK (recipient_id = (SELECT public.auth_profile_id()));

COMMIT;
