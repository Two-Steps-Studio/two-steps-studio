-- Moderators replace an inappropriate nick or take down a profile picture,
-- with a reason the person gets as a notification (/admin/moderation).
--
-- - *_locked_until : until then the person cannot change it ('infinity' =
--                    until a moderator lifts it).
-- - blocked_*      : what was taken down never comes back, lock or no lock.
-- - moderated_at   : set together with a moderator's change; that is how the
--                    guard tells it from any other write.
--
-- The guard is in the database because the profile is written from several
-- places: the browser with the person's own session, the upload route, and
-- the Discord bot, which copies the Discord name and picture on messages and
-- every minute, and would bring the old ones back.
--
-- None of these columns is in the browser's column grants
-- (secure-profile-identity.sql), so people can read their own lock but not
-- change it. public_profiles does not show them.
--
-- Requires add-profile-handles.sql and add-notification-mutes.sql.
-- HOW TO APPLY: part of src/db/rebuild-all.sql; safe to run repeatedly.

BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS nick_locked_until timestamptz,
  ADD COLUMN IF NOT EXISTS avatar_locked_until timestamptz,
  ADD COLUMN IF NOT EXISTS blocked_nicks text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS blocked_avatars text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS moderated_at timestamptz;

-- The same Discord picture has many addresses (size, format, the site's own
-- proxy), so it is compared by its hash; anything else by the whole address.
CREATE OR REPLACE FUNCTION public.avatar_key(p_url text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT coalesce(
    substring(p_url FROM 'discord.*avatars(?:/|%2F)[0-9]+(?:/|%2F)([0-9A-Za-z_]+)'),
    p_url)
$$;

CREATE OR REPLACE FUNCTION public.profiles_moderation_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.moderated_at IS DISTINCT FROM OLD.moderated_at THEN
    RETURN NEW; -- the moderator's own change
  END IF;

  IF (NEW.username IS DISTINCT FROM OLD.username
      AND (OLD.nick_locked_until > now() OR lower(btrim(NEW.username)) = ANY (OLD.blocked_nicks)))
     OR (NEW.handle IS DISTINCT FROM OLD.handle
      AND (OLD.nick_locked_until > now() OR lower(NEW.handle) = ANY (OLD.blocked_nicks))) THEN
    -- The person is told. The bot is not: an error would also throw away the
    -- roles it saves in the same write.
    IF current_user = 'authenticated' THEN
      RAISE EXCEPTION 'nick_blocked';
    END IF;
    NEW.username := OLD.username;
    NEW.handle := OLD.handle;
  END IF;

  -- Silent for everyone: the profile form sends the picture along with every
  -- save, and falls back to the Discord one when there is none.
  IF NEW.avatar_url IS DISTINCT FROM OLD.avatar_url AND NEW.avatar_url IS NOT NULL
     AND (OLD.avatar_locked_until > now() OR public.avatar_key(NEW.avatar_url) = ANY (OLD.blocked_avatars)) THEN
    NEW.avatar_url := OLD.avatar_url;
  END IF;
  RETURN NEW;
END;
$$;

-- Runs after profiles_default_handle (triggers fire in name order), so it
-- also sees the handle that one fills in.
DROP TRIGGER IF EXISTS profiles_moderation_guard ON public.profiles;
CREATE TRIGGER profiles_moderation_guard
  BEFORE UPDATE OF username, handle, avatar_url ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_moderation_guard();

-- p_nick: the new nick, NULL leaves it. The address /u/<handle> is made from
-- the nick, so it is made again from the new one.
-- p_lock_days: 0 = no lock, NULL = until a moderator lifts it.
-- Returns what was there before, for the audit log.
CREATE OR REPLACE FUNCTION public.moderate_profile(
  p_profile text, p_nick text, p_remove_avatar boolean, p_lock_days int, p_reason text, p_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  old public.profiles;
  locked timestamptz := CASE WHEN p_lock_days IS NULL THEN 'infinity'::timestamptz
                             WHEN p_lock_days > 0 THEN now() + make_interval(days => p_lock_days) END;
  why jsonb := jsonb_strip_nulls(jsonb_build_object('reason', p_reason, 'note', p_note));
BEGIN
  SELECT * INTO old FROM public.profiles WHERE id = p_profile FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'user_not_found'; END IF;

  IF p_nick IS NOT NULL THEN
    UPDATE public.profiles SET
      username = p_nick,
      handle = NULL, -- profiles_default_handle fills it from the new nick
      nick_locked_until = locked,
      blocked_nicks = (
        SELECT coalesce(array_agg(DISTINCT n), '{}')
        FROM unnest(old.blocked_nicks || ARRAY[lower(btrim(old.username)), lower(old.handle)]) AS n
        WHERE n <> '' AND n NOT IN (lower(p_nick), public.handle_base(p_nick))),
      moderated_at = clock_timestamp()
    WHERE id = p_profile;
    PERFORM public.notify(p_profile, 'moderation', NULL, NULL, NULL, why || '{"action": "nick_changed"}');
  END IF;

  IF p_remove_avatar THEN
    UPDATE public.profiles SET
      avatar_url = NULL,
      avatar_locked_until = locked,
      blocked_avatars = CASE WHEN old.avatar_url IS NULL THEN blocked_avatars
        ELSE array_append(array_remove(blocked_avatars, public.avatar_key(old.avatar_url)), public.avatar_key(old.avatar_url)) END,
      moderated_at = clock_timestamp()
    WHERE id = p_profile;
    PERFORM public.notify(p_profile, 'moderation', NULL, NULL, NULL, why || '{"action": "avatar_removed"}');
  END IF;

  RETURN jsonb_build_object('username', old.username, 'handle', old.handle, 'avatar_url', old.avatar_url);
END;
$$;

REVOKE ALL ON FUNCTION public.moderate_profile(text, text, boolean, int, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.moderate_profile(text, text, boolean, int, text, text) TO service_role;

COMMIT;
