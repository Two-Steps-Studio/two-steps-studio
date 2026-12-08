-- Films: a fifth island (/films, projects at /films/<slug>), owner's
-- decision 2026-12-08. Widens the two island checks; nothing else changes.
--
-- Requires add-projects.sql and add-profile-handles.sql.
-- Run once in the Supabase SQL Editor; safe to run twice.

BEGIN;

ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_island_check;
ALTER TABLE public.projects ADD CONSTRAINT projects_island_check
  CHECK (island IN ('studio', 'dev', 'games', 'records', 'films'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_island_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_island_check
  CHECK (profile_island IN ('studio', 'games', 'records', 'dev', 'films'));

COMMIT;
