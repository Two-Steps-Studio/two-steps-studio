-- Lets a user choose whether the bot keeps their avatar in step with
-- Discord. Off by default: the bot used to overwrite profiles.avatar_url
-- with the Discord avatar on every message and every 60 s, wiping avatars
-- people uploaded on the site. With this off the bot only fills an empty
-- avatar_url (so Discord-only members still get a picture).
--
-- A column of its own rather than a key in profiles.settings, because
-- settings holds isAdmin and must never become writable by its owner.
--
-- HOW TO APPLY: part of src/db/rebuild-all.sql; safe to run repeatedly.

BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS discord_avatar_sync boolean NOT NULL DEFAULT false;

-- The "own profile" UPDATE policy still limits this to the caller's row.
GRANT UPDATE (discord_avatar_sync) ON public.profiles TO authenticated;

COMMIT;
