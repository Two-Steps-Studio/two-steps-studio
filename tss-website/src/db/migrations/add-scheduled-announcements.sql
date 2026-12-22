-- Announcements with a send time (/admin/bot, /admin/events).
-- bot_commands.run_at: the bot leaves a pending row alone until then
-- (NULL = right away, as before). A scheduled row can be cancelled from the
-- panel: status 'cancelled'. bot_commands comes from tss-dc-bot/db/, so it
-- is only changed here when it exists.

DO $$
BEGIN
  IF to_regclass('public.bot_commands') IS NOT NULL THEN
    ALTER TABLE public.bot_commands ADD COLUMN IF NOT EXISTS run_at timestamptz;
    ALTER TABLE public.bot_commands DROP CONSTRAINT IF EXISTS bot_commands_status_check;
    ALTER TABLE public.bot_commands ADD CONSTRAINT bot_commands_status_check
      CHECK (status IN ('pending', 'done', 'failed', 'cancelled'));
    CREATE INDEX IF NOT EXISTS bot_commands_due_idx ON public.bot_commands (run_at) WHERE status = 'pending';
  END IF;
END $$;
