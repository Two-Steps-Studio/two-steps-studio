-- Who is on a voice channel right now and since when. index.js reads it on
-- startup (reconcileVoiceSessions), so people who were on voice during a bot
-- restart keep the XP and coins for that time.
--
-- HOW TO APPLY: paste into the Supabase SQL Editor and run once.
-- Idempotent: safe to run multiple times.
--
-- No foreign key to profiles: the row is written when someone joins, which
-- can be before they have a profile.
--
-- RLS enabled with no policies -- deny-by-default, bot only touches this
-- through its service-role client.

CREATE TABLE IF NOT EXISTS voice_sessions (
    user_id TEXT PRIMARY KEY,
    guild_id TEXT NOT NULL,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE voice_sessions ENABLE ROW LEVEL SECURITY;
