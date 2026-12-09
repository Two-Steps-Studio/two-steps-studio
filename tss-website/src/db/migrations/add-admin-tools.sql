-- Admin panel tools (kenic 2026-12-09).
--
-- 1. admin_audit_log: who changed what in /admin (money, VIP, bot settings,
--    commands sent to the bot). Written and read only by the website's
--    server code with the service role, after its own admin check: RLS on,
--    no policies, no grants for browser roles.
-- 2. bot_commands accepts announcements and moderation from the panel
--    (warn / timeout / ban / unban), and mod_actions can record an unban.
--    Both tables come from tss-dc-bot/db/; they are only changed here when
--    they exist.

CREATE TABLE IF NOT EXISTS public.admin_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id text NOT NULL,
  action text NOT NULL CHECK (char_length(action) BETWEEN 1 AND 64),
  target text CHECK (target IS NULL OR char_length(target) <= 200),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_audit_log_created_idx ON public.admin_audit_log (created_at DESC);

ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_audit_log FROM anon, authenticated;

DO $$
BEGIN
  IF to_regclass('public.bot_commands') IS NOT NULL THEN
    ALTER TABLE public.bot_commands DROP CONSTRAINT IF EXISTS bot_commands_type_check;
    ALTER TABLE public.bot_commands ADD CONSTRAINT bot_commands_type_check
      CHECK (type IN ('giveaway_start', 'ticket_panel', 'announcement',
                      'mod_warn', 'mod_timeout', 'mod_ban', 'mod_unban'));
  END IF;

  IF to_regclass('public.mod_actions') IS NOT NULL THEN
    ALTER TABLE public.mod_actions DROP CONSTRAINT IF EXISTS mod_actions_type_check;
    ALTER TABLE public.mod_actions ADD CONSTRAINT mod_actions_type_check
      CHECK (type IN ('kick', 'ban', 'timeout', 'unban'));
  END IF;
END $$;
