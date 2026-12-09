-- Lets a user turn off kinds of notifications in Settings (comments,
-- reactions, new followers, project invites). Moderation notices can't be
-- muted: the CHECK only accepts the four kinds below.
--
-- A column of its own rather than a key in profiles.settings, because
-- settings holds isAdmin and must never become writable by its owner.
--
-- Needs add-notifications.sql first (redefines its notify()).
-- HOW TO APPLY: part of src/db/rebuild-all.sql; safe to run repeatedly.

BEGIN;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS notifications_muted text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_notifications_muted_kinds,
  ADD CONSTRAINT profiles_notifications_muted_kinds
    CHECK (notifications_muted <@ ARRAY['comment', 'reaction', 'follow', 'invite']::text[]);

-- The "own profile" UPDATE policy still limits this to the caller's row.
GRANT UPDATE (notifications_muted) ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.notify(
  p_recipient text, p_kind text, p_actor text,
  p_post uuid DEFAULT NULL, p_project uuid DEFAULT NULL, p_data jsonb DEFAULT '{}'::jsonb)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  INSERT INTO public.notifications (recipient_id, kind, actor_id, post_id, project_id, data)
  SELECT p_recipient, p_kind, p_actor, p_post, p_project, p_data
  WHERE p_recipient IS NOT NULL AND p_recipient IS DISTINCT FROM p_actor
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = p_recipient AND p_kind = ANY (notifications_muted))
$$;
REVOKE ALL ON FUNCTION public.notify(text, text, text, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;

COMMIT;
