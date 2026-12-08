-- Public profiles at /u/<handle> (plan: "/profile/[id] -> /u/[nazwa]",
-- banner-wyspa, portfolio, visibility settings).
--
-- - handle           : the name in the address, unique, a-z 0-9 _ (3-30).
--                      Existing users get one from their username; new rows
--                      and a cleared handle get one by trigger.
-- - profile_island   : which island is the profile banner.
-- - show_projects / show_achievements / show_stats : what the public page
--                      shows. Balance, VIP and private data are never on it.
-- - public_profiles  : the same view with those columns appended.
--
-- Requires secure-profile-identity.sql (column grants on profiles). Run once
-- in the Supabase SQL Editor. If CREATE OR REPLACE VIEW fails with "cannot
-- change name of view column", the live view differs from
-- lock-down-profiles-rls.sql: compare with \d+ public_profiles first.

BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS handle text,
  ADD COLUMN IF NOT EXISTS profile_island text NOT NULL DEFAULT 'studio',
  ADD COLUMN IF NOT EXISTS show_projects boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS show_achievements boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS show_stats boolean NOT NULL DEFAULT true;

DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_handle_format
    CHECK (handle IS NULL OR handle ~ '^[a-z0-9_]{3,30}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_island_check
    CHECK (profile_island IN ('studio', 'games', 'records', 'dev'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- "Kenić Ąbc!" -> "kenic_abc"; shorter than 3 characters -> "user".
CREATE OR REPLACE FUNCTION public.handle_base(p_name text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE WHEN char_length(b) >= 3 THEN b ELSE 'user' END
  FROM (
    SELECT left(trim(both '_' FROM regexp_replace(
      lower(translate(coalesce(p_name, ''), 'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ', 'acelnoszzACELNOSZZ')),
      '[^a-z0-9_]+', '_', 'g')), 24) AS b
  ) s
$$;

-- Backfill: the oldest account keeps the plain name, the rest get _2, _3...
WITH ranked AS (
  SELECT id, public.handle_base(username) AS base,
         row_number() OVER (PARTITION BY public.handle_base(username)
                            ORDER BY joined_at NULLS LAST, id) AS n
  FROM public.profiles
  WHERE handle IS NULL
)
UPDATE public.profiles p
SET handle = CASE WHEN r.n = 1 AND NOT EXISTS (
                    SELECT 1 FROM public.profiles o WHERE o.handle = r.base)
                  THEN r.base ELSE r.base || '_' || r.n END
FROM ranked r
WHERE p.id = r.id;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_handle_key ON public.profiles (handle);

-- New accounts (bot or website) and a cleared handle: next free name.
CREATE OR REPLACE FUNCTION public.profiles_default_handle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  base text;
  candidate text;
  n int := 1;
BEGIN
  IF NEW.handle IS NOT NULL AND NEW.handle <> '' THEN
    RETURN NEW;
  END IF;
  base := public.handle_base(NEW.username);
  candidate := base;
  WHILE EXISTS (SELECT 1 FROM public.profiles p WHERE p.handle = candidate AND p.id <> NEW.id) LOOP
    n := n + 1;
    candidate := base || '_' || n;
  END LOOP;
  NEW.handle := candidate;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_default_handle ON public.profiles;
CREATE TRIGGER profiles_default_handle
  BEFORE INSERT OR UPDATE OF handle ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_default_handle();

-- The owner edits these from their own profile page.
GRANT UPDATE (handle, profile_island, show_projects, show_achievements, show_stats)
  ON public.profiles TO authenticated;

-- Same columns as lock-down-profiles-rls.sql, new ones appended.
CREATE OR REPLACE VIEW public.public_profiles AS
SELECT
  id, discord_id, username, avatar_url, level, xp, weekly_xp,
  money, bank, equipped_frame, equipped_nick_color, background,
  discord_roles, total_messages, total_voice_minutes, joined_at,
  handle, profile_island, show_projects, show_achievements, show_stats
FROM public.profiles;

GRANT SELECT ON public.public_profiles TO anon, authenticated;

COMMIT;
