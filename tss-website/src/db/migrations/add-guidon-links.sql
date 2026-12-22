-- A game report turned into a Guidon task (kenic 2026-12-21, /admin/reports
-- "Zadanie w Guidonie"): the task's id, so the report links to it and is
-- never sent twice. Only changed when game_reports exists.
--
-- Run once in the Supabase SQL Editor; it is one transaction.

BEGIN;

DO $$
BEGIN
  IF to_regclass('public.game_reports') IS NOT NULL THEN
    ALTER TABLE public.game_reports ADD COLUMN IF NOT EXISTS guidon_task_id uuid;
  END IF;
END $$;

COMMIT;
