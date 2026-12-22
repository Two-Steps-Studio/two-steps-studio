-- Members synced with Discord (kenic 2026-12-21, /admin/members).
--
-- role_mappings: which Discord role stands for which place in the studio.
-- A row ties one Discord role either to a team (every member, or only its
-- leads) or to a site role (ADMIN, MODERATOR - user_roles rows by user_id).
-- Both directions use it (kenic's choice: the last change wins):
-- - a change in /admin queues a bot_commands 'member_sync'; the bot sets the
--   person's mapped Discord roles to match the database;
-- - a mapped role given or taken on Discord is written back to
--   team_members / user_roles by the bot (guildMemberUpdate);
-- - 'role_mapping_sync' runs once after a mapping is added: whoever holds
--   the role on Discord joins on the site and vice versa (a union, so
--   nobody loses a role by adding a mapping).
--
-- Written and read only by the website's admin routes and the bot, both
-- with the service role: RLS on, no grants for browser roles.
--
-- Requires add-team-hub.sql and add-admin-tools.sql.
-- Run once in the Supabase SQL Editor; it is one transaction.

BEGIN;

CREATE TABLE IF NOT EXISTS public.role_mappings (
  discord_role_id text PRIMARY KEY CHECK (discord_role_id ~ '^\d{15,20}$'),
  team_id uuid REFERENCES public.teams(id) ON DELETE CASCADE,
  team_role text CHECK (team_role IN ('member', 'lead')),
  global_role text CHECK (global_role IN ('ADMIN', 'MODERATOR')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (team_id IS NOT NULL AND team_role IS NOT NULL AND global_role IS NULL) OR
    (team_id IS NULL AND team_role IS NULL AND global_role IS NOT NULL)
  )
);
-- One Discord role per place, so the bot never has to pick between two.
CREATE UNIQUE INDEX IF NOT EXISTS role_mappings_team_idx ON public.role_mappings (team_id, team_role) WHERE team_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS role_mappings_global_idx ON public.role_mappings (global_role) WHERE global_role IS NOT NULL;

ALTER TABLE public.role_mappings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.role_mappings FROM anon, authenticated;

DO $$
BEGIN
  IF to_regclass('public.bot_commands') IS NOT NULL THEN
    ALTER TABLE public.bot_commands DROP CONSTRAINT IF EXISTS bot_commands_type_check;
    ALTER TABLE public.bot_commands ADD CONSTRAINT bot_commands_type_check
      CHECK (type IN ('giveaway_start', 'ticket_panel', 'announcement',
                      'mod_warn', 'mod_timeout', 'mod_ban', 'mod_unban',
                      'member_sync', 'role_mapping_sync'));
  END IF;
END $$;

COMMIT;
