-- Counts site visitors per time bucket in the database, so
-- /api/site-stats-history no longer pages every site_presence row of the
-- last 24 hours into the server (PostgREST returns 1000 rows a request).
-- The route keeps its JS counting as a fallback until this function exists.
--
-- plpgsql so this can be created before site_presence exists (a SQL
-- function body is checked at creation). Service role only: callers get
-- counts, never session or user ids, but nothing else needs to call it.
-- HOW TO APPLY: part of src/db/rebuild-all.sql; safe to run repeatedly.

BEGIN;

CREATE OR REPLACE FUNCTION public.site_presence_buckets(
  p_start timestamptz, p_bucket_seconds int DEFAULT 900)
RETURNS TABLE (bucket timestamptz, total bigint, logged_in bigint, anonymous bigint)
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
    SELECT to_timestamp(floor(extract(epoch FROM p.seen_at) / p_bucket_seconds) * p_bucket_seconds),
           count(DISTINCT p.session_id),
           count(DISTINCT p.session_id) FILTER (WHERE p.user_id IS NOT NULL),
           count(DISTINCT p.session_id) FILTER (WHERE p.user_id IS NULL)
    FROM public.site_presence p
    WHERE p.seen_at >= p_start
    GROUP BY 1
    ORDER BY 1;
END
$$;
REVOKE ALL ON FUNCTION public.site_presence_buckets(timestamptz, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.site_presence_buckets(timestamptz, int) TO service_role;

COMMIT;
