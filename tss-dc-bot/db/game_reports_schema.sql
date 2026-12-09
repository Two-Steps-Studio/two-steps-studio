-- Game reports: bug reports and feedback for TSS games, sent from the
-- website or from Discord (/bug, gameReports.js).
--
-- REFERENCE COPY ONLY: the canonical migration lives in
-- tss-website/src/db/migrations/ (it also owns RLS and indexes). Keep the
-- columns here in step with it. The bot only writes through its
-- service-role client.

CREATE TABLE IF NOT EXISTS game_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    reporter_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
    discord_id TEXT,
    kind TEXT NOT NULL CHECK (kind IN ('bug', 'feedback')),
    body TEXT NOT NULL CHECK (char_length(body) BETWEEN 10 AND 2000),
    version TEXT CHECK (version IS NULL OR char_length(version) <= 50),
    platform TEXT CHECK (platform IS NULL OR platform IN ('pc', 'linux', 'mac', 'android', 'ios', 'other')),
    screenshot_url TEXT,
    source TEXT NOT NULL CHECK (source IN ('web', 'discord')),
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'confirmed', 'fixed', 'closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
