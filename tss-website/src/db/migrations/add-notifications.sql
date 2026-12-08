-- Real notifications (plan: "prawdziwa tabela powiadomień"): replies,
-- reactions, new followers, posts in followed projects, project
-- invitations and moderation decisions. Replaces the /notifications page
-- that was assembled from news / e_sport_events / dev_tasks.
--
-- Rows are written only by the triggers below (SECURITY DEFINER), never by
-- the browser. A person reads, marks read and deletes their own.
-- Old rows are purged after 6 months (daily with pg_cron when enabled).
--
-- Requires add-community.sql (and so add-projects.sql).
-- Run once in the Supabase SQL Editor; it is one transaction.

BEGIN;

-- drop-unused-tables.sql removed an older, unused notifications table; this
-- one is new, so make sure nothing of the old shape is left.
DO $$
BEGIN
  IF to_regclass('public.notifications') IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM information_schema.columns
                     WHERE table_schema = 'public' AND table_name = 'notifications'
                       AND column_name = 'recipient_id') THEN
    RAISE EXCEPTION 'An old public.notifications table exists; drop it first (drop-unused-tables.sql)';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.notifications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  recipient_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN
    ('comment', 'reaction', 'follow', 'project_post', 'invite', 'moderation')),
  actor_id text REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id uuid REFERENCES public.posts(id) ON DELETE CASCADE,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  -- Small extras for the text (reaction kind, short excerpt).
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_inbox_idx ON public.notifications (recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS notifications_unread_idx ON public.notifications (recipient_id) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS notifications_created_idx ON public.notifications (created_at);

REVOKE ALL ON public.notifications FROM anon, authenticated;
GRANT SELECT, DELETE ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Notifications - own" ON public.notifications;
CREATE POLICY "Notifications - own" ON public.notifications
  FOR ALL TO authenticated
  USING (recipient_id = public.auth_discord_id())
  WITH CHECK (recipient_id = public.auth_discord_id());

-- One helper so every trigger skips self-notifications the same way.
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
$$;
REVOKE ALL ON FUNCTION public.notify(text, text, text, uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_on_comment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.notify(p.author_id, 'comment', NEW.author_id, NEW.post_id, NULL,
                        jsonb_build_object('excerpt', left(NEW.body, 140)))
  FROM public.posts p WHERE p.id = NEW.post_id;
  RETURN NULL;
END $$;

-- Reactions: one unread notification per person per post, not one per tap.
CREATE OR REPLACE FUNCTION public.notify_on_reaction()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.notifications n
             WHERE n.kind = 'reaction' AND n.post_id = NEW.post_id
               AND n.actor_id = NEW.profile_id AND n.read_at IS NULL) THEN
    RETURN NULL;
  END IF;
  PERFORM public.notify(p.author_id, 'reaction', NEW.profile_id, NEW.post_id, NULL,
                        jsonb_build_object('reaction', NEW.kind))
  FROM public.posts p WHERE p.id = NEW.post_id;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.notify_on_follow()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.profile_id IS NOT NULL THEN
    PERFORM public.notify(NEW.profile_id, 'follow', NEW.follower_id);
  END IF;
  RETURN NULL;
END $$;

-- A post about a project reaches the project's followers.
CREATE OR REPLACE FUNCTION public.notify_on_project_post()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.project_id IS NULL THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.notifications (recipient_id, kind, actor_id, post_id, project_id, data)
  SELECT f.follower_id, 'project_post', NEW.author_id, NEW.id, NEW.project_id,
         jsonb_build_object('excerpt', left(NEW.body, 140))
  FROM public.follows f
  WHERE f.project_id = NEW.project_id AND f.follower_id <> NEW.author_id;
  RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION public.notify_on_invite()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.status = 'invited' THEN
    PERFORM public.notify(NEW.profile_id, 'invite', NEW.invited_by, NULL, NEW.project_id,
                          jsonb_build_object('role', NEW.role));
  END IF;
  RETURN NULL;
END $$;

-- A moderator hid (or restored) a post or comment: tell its author.
-- Auto-hiding after reports is not a decision yet, so it stays silent.
CREATE OR REPLACE FUNCTION public.notify_on_moderation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  target_post uuid;
BEGIN
  -- NEW.post_id only exists on comments, so read it through jsonb.
  target_post := CASE WHEN TG_TABLE_NAME = 'posts' THEN NEW.id
                      ELSE (to_jsonb(NEW) ->> 'post_id')::uuid END;
  IF NEW.hidden_reason = 'moderator' AND OLD.hidden_reason IS DISTINCT FROM 'moderator' THEN
    PERFORM public.notify(NEW.author_id, 'moderation', NULL, target_post, NULL,
      jsonb_build_object('action', 'hidden', 'target', TG_TABLE_NAME));
  ELSIF OLD.hidden_at IS NOT NULL AND NEW.hidden_at IS NULL THEN
    PERFORM public.notify(NEW.author_id, 'moderation', NULL, target_post, NULL,
      jsonb_build_object('action', 'restored', 'target', TG_TABLE_NAME));
  END IF;
  RETURN NULL;
END $$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['notify_on_comment', 'notify_on_reaction', 'notify_on_follow',
                           'notify_on_project_post', 'notify_on_invite', 'notify_on_moderation'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%I() FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS notify_on_comment ON public.post_comments;
CREATE TRIGGER notify_on_comment AFTER INSERT ON public.post_comments
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_comment();
DROP TRIGGER IF EXISTS notify_on_reaction ON public.post_reactions;
CREATE TRIGGER notify_on_reaction AFTER INSERT ON public.post_reactions
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_reaction();
DROP TRIGGER IF EXISTS notify_on_follow ON public.follows;
CREATE TRIGGER notify_on_follow AFTER INSERT ON public.follows
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_follow();
DROP TRIGGER IF EXISTS notify_on_project_post ON public.posts;
CREATE TRIGGER notify_on_project_post AFTER INSERT ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_project_post();
DROP TRIGGER IF EXISTS notify_on_invite ON public.project_members;
CREATE TRIGGER notify_on_invite AFTER INSERT ON public.project_members
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_invite();
DROP TRIGGER IF EXISTS notify_on_moderation ON public.posts;
CREATE TRIGGER notify_on_moderation AFTER UPDATE OF hidden_at, hidden_reason ON public.posts
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_moderation();
DROP TRIGGER IF EXISTS notify_on_moderation ON public.post_comments;
CREATE TRIGGER notify_on_moderation AFTER UPDATE OF hidden_at, hidden_reason ON public.post_comments
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_moderation();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'purge-old-notifications';
    PERFORM cron.schedule('purge-old-notifications', '27 3 * * *',
      $job$DELETE FROM public.notifications WHERE created_at < now() - interval '6 months'$job$);
  END IF;
END $$;

COMMIT;
