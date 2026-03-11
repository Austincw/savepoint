-- Move pg_trgm from the public schema to the extensions schema.
--
-- Having extensions in public is a security warning because it exposes
-- extension functions to PostgREST's public API surface unnecessarily.
--
-- The extensions schema is in Supabase's default search_path, so all
-- pg_trgm operators and functions (similarity, %, gin_trgm_ops) remain
-- fully accessible to application queries after this move.
--
-- The GIN index (Game_title_trgm_idx) was already dropped in migration
-- 20260302182038, so there are no dependent objects to recreate.

DROP EXTENSION IF EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
