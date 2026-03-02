-- Enable pg_trgm extension for trigram-based fuzzy text search.
-- This allows similarity() queries that tolerate typos (e.g. "Eldin Ring" → "Elden Ring").
-- pg_trgm is pre-installed on Supabase; CREATE EXTENSION just activates it.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- GIN trigram index on Game.title for fast similarity lookups.
-- GIN is preferred over GIST for static/read-heavy data.
CREATE INDEX IF NOT EXISTS "Game_title_trgm_idx" ON "Game" USING gin (title gin_trgm_ops);
