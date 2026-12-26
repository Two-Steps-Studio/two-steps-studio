-- Games on a player's account: "Add to account" on a game page puts the
-- game here, and only then can it be installed in the desktop app. The
-- library shows the same games on every computer.
--
-- Read and written only by the site's server code (/api/user/games) with
-- the service role, which knows the caller's profile id; no browser role
-- can touch the table.
-- HOW TO APPLY: part of src/db/rebuild-all.sql; safe to run repeatedly.

CREATE TABLE IF NOT EXISTS public.game_library (
  profile_id text NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  game_id integer NOT NULL REFERENCES public.games (id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (profile_id, game_id)
);
CREATE INDEX IF NOT EXISTS game_library_game_idx ON public.game_library (game_id);

ALTER TABLE public.game_library ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.game_library FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.game_library TO service_role;
