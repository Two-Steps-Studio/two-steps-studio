-- Studio watch (kenic 2026-12-21, /admin pulpit). The bot checks the website,
-- the database, ZEANO and Guidon every 5 minutes (tss-dc-bot/studioWatch.js)
-- and keeps one row per service here: up or down, since when, last answer.
-- Written by the bot and read by the website's admin route, both with the
-- service role: RLS on, no grants for browser roles.
--
-- Run once in the Supabase SQL Editor; it is one transaction.

BEGIN;

CREATE TABLE IF NOT EXISTS public.studio_status (
  key text PRIMARY KEY CHECK (key IN ('site', 'database', 'zeano', 'guidon')),
  ok boolean NOT NULL,
  detail text CHECK (detail IS NULL OR char_length(detail) <= 200),
  since timestamptz NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.studio_status ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.studio_status FROM anon, authenticated;

COMMIT;
