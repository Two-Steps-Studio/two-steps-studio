-- Journal: news, devlogs and announcements in one table (decision 5 / plan
-- "news rozszerzone o typ i opcjonalny project_id"). news stays the table;
-- this adds what the Journal pages need.
--
-- - kind       : news / devlog / announcement
-- - project_id : a devlog belongs to a project (shown on its page)
-- - slug       : /journal/<slug>; existing rows get "<title>-<id>"
-- - title_en / content_en : English text (decision 15). title / content
--   stay the Polish text, so nothing that reads news today breaks.
--
-- Requires add-projects.sql. Run once in the Supabase SQL Editor.
-- Writing news stays as today (SQL Editor / service role); read access
-- is not changed here. The site only shows rows with published_at <= now().

BEGIN;

ALTER TABLE public.news
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'news',
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS slug text,
  ADD COLUMN IF NOT EXISTS title_en text,
  ADD COLUMN IF NOT EXISTS content_en text,
  -- Read by the Journal; older databases never had these two.
  ADD COLUMN IF NOT EXISTS author text,
  ADD COLUMN IF NOT EXISTS image_url text;

DO $$ BEGIN
  ALTER TABLE public.news ADD CONSTRAINT news_kind_check
    CHECK (kind IN ('news', 'devlog', 'announcement'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE public.news ADD CONSTRAINT news_slug_format
    CHECK (slug IS NULL OR (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) <= 100));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Backfill before the unique index: the id suffix keeps every slug unique.
UPDATE public.news
SET slug = COALESCE(
  NULLIF(left(trim(both '-' FROM regexp_replace(
    lower(translate(title, 'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ', 'acelnoszzACELNOSZZ')),
    '[^a-z0-9]+', '-', 'g')), 80), ''),
  'wpis') || '-' || id
WHERE slug IS NULL;

-- left() can end on a dash; the CHECK above would refuse it on the next
-- write, so tidy it now.
UPDATE public.news SET slug = regexp_replace(slug, '-{2,}', '-', 'g')
WHERE slug ~ '-{2,}';

CREATE UNIQUE INDEX IF NOT EXISTS news_slug_key ON public.news (slug);
CREATE INDEX IF NOT EXISTS news_published_idx ON public.news (published_at DESC);
CREATE INDEX IF NOT EXISTS news_project_idx ON public.news (project_id, published_at DESC);

-- New rows without a slug get one from the title, like the backfill.
CREATE OR REPLACE FUNCTION public.news_default_slug()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.slug IS NULL OR NEW.slug = '' THEN
    NEW.slug := regexp_replace(COALESCE(
      NULLIF(left(trim(both '-' FROM regexp_replace(
        lower(translate(NEW.title, 'ąćęłńóśźżĄĆĘŁŃÓŚŹŻ', 'acelnoszzACELNOSZZ')),
        '[^a-z0-9]+', '-', 'g')), 80), ''),
      'wpis') || '-' || NEW.id, '-{2,}', '-', 'g');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS news_default_slug ON public.news;
CREATE TRIGGER news_default_slug
  BEFORE INSERT OR UPDATE OF slug, title ON public.news
  FOR EACH ROW EXECUTE FUNCTION public.news_default_slug();

COMMIT;
