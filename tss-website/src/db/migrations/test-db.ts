// Supabase pieces the migrations rely on, for running them on PGlite in
// tests: roles, auth.uid(), auth.identities, auth_discord_id() from
// secure-profile-identity.sql, and minimal versions of the tables they alter.
export const STUBS = `
  CREATE ROLE anon NOLOGIN;
  CREATE ROLE authenticated NOLOGIN;
  CREATE ROLE service_role NOLOGIN BYPASSRLS;
  CREATE SCHEMA auth;
  GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  CREATE TABLE auth.identities (user_id uuid, provider text, provider_id text,
    created_at timestamptz DEFAULT now());
  CREATE FUNCTION public.auth_discord_id() RETURNS text LANGUAGE sql STABLE
    SECURITY DEFINER SET search_path = '' AS $$
      SELECT i.provider_id FROM auth.identities i
      WHERE i.user_id = auth.uid() AND i.provider = 'discord'
      ORDER BY i.created_at LIMIT 1 $$;
  CREATE TABLE public.profiles (id text PRIMARY KEY);
  CREATE TABLE public.games (id serial PRIMARY KEY, title text NOT NULL,
    short_description text, full_description text, thumbnail_url text,
    banner_url text, status text DEFAULT 'draft', visibility text DEFAULT 'private',
    featured boolean DEFAULT false, created_at timestamptz DEFAULT now());
  CREATE TABLE public.music_tracks (id serial PRIMARY KEY);
  CREATE TABLE public.podcast_series (id serial PRIMARY KEY);
  CREATE TABLE public.news (id serial PRIMARY KEY, title text NOT NULL, content text,
    image_url text, category text, author text, published_at timestamptz);
  GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;
