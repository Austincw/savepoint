-- ============================================================
-- RLS Policies for Savepoint
-- ============================================================
-- The postgres superuser (Prisma) bypasses RLS — these policies
-- have zero effect on the application. They govern direct
-- PostgREST access via the Supabase anon/authenticated JWT only.
--
-- Policy groups:
--   1. Game reference data    → anon + authenticated SELECT
--   2. Public social content  → authenticated SELECT only
--   3. Sensitive / internal   → deny all (no policy added)
-- ============================================================

-- ============================================================
-- 1. Game reference data — readable by anonymous users
-- ============================================================

CREATE POLICY "anon_select_game"
  ON "public"."Game" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_genre"
  ON "public"."Genre" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_platform"
  ON "public"."Platform" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_theme"
  ON "public"."Theme" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_game_mode_option"
  ON "public"."GameModeOption" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_company"
  ON "public"."Company" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_franchise"
  ON "public"."Franchise" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_igdb_collection"
  ON "public"."IgdbCollection" FOR SELECT TO anon USING (true);

-- Game join tables (reference data — same public read)
CREATE POLICY "anon_select_game_genre"
  ON "public"."GameGenre" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_game_platform"
  ON "public"."GamePlatform" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_game_theme"
  ON "public"."GameTheme" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_game_mode_entry"
  ON "public"."GameModeEntry" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_game_developer"
  ON "public"."GameDeveloper" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_game_publisher"
  ON "public"."GamePublisher" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_game_franchise"
  ON "public"."GameFranchise" FOR SELECT TO anon USING (true);

CREATE POLICY "anon_select_game_collection"
  ON "public"."GameCollection" FOR SELECT TO anon USING (true);

-- ============================================================
-- 2. Public social content — authenticated users only
-- ============================================================
-- Any user holding a valid Supabase JWT may read all public
-- social content (profiles, logs, reviews, lists, follows).
-- This mirrors what the web app shows to signed-in users.
--
-- Notifications are restricted: only the recipient can read
-- their own rows (auth.uid() matches the userId foreign key).
-- ============================================================

CREATE POLICY "auth_select_user"
  ON "public"."User" FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_select_game_log"
  ON "public"."GameLog" FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_select_game_log_platform"
  ON "public"."GameLogPlatform" FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_select_play_session"
  ON "public"."PlaySession" FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_select_review"
  ON "public"."Review" FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_select_review_like"
  ON "public"."ReviewLike" FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_select_comment"
  ON "public"."Comment" FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_select_comment_like"
  ON "public"."CommentLike" FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_select_game_list"
  ON "public"."GameList" FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_select_game_list_entry"
  ON "public"."GameListEntry" FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_select_game_list_like"
  ON "public"."GameListLike" FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_select_follow"
  ON "public"."Follow" FOR SELECT TO authenticated USING (true);

CREATE POLICY "auth_select_activity"
  ON "public"."Activity" FOR SELECT TO authenticated USING (true);

-- Notifications: only the owning user may read their own rows.
-- auth.uid() returns the UUID from the Supabase JWT, cast to
-- text to match the string "userId" column from Auth.js.
CREATE POLICY "auth_select_own_notification"
  ON "public"."Notification"
  FOR SELECT TO authenticated
  USING (auth.uid()::text = "userId");

-- ============================================================
-- 3. Sensitive / internal tables — deny all (no policy)
-- ============================================================
-- These tables have RLS enabled (migration 20260304000000) but
-- deliberately have no policies, so the PostgreSQL default of
-- DENY ALL applies for anon and authenticated roles:
--
--   _prisma_migrations   — internal migration tracking
--   Account              — OAuth provider tokens
--   Session              — Auth.js session secrets
--   VerificationToken    — one-time email verification tokens
--   MobileRefreshToken   — SHA-256 hashed refresh tokens
--   PlatformAccount      — PSN / Xbox linked account data
--   Achievement          — trophy/achievement catalog
--   UserAchievement      — per-user trophy unlock data
-- ============================================================
