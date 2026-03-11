-- Enable Row Level Security on all public tables.
--
-- Context: All data access goes through Prisma, which connects as the
-- `postgres` superuser. Superusers bypass RLS in PostgreSQL, so these
-- changes have zero effect on the application.
--
-- What this blocks: direct PostgREST queries via the Supabase anon/service
-- key (e.g. https://[project].supabase.co/rest/v1/User). Without RLS,
-- anyone with the public anon key could read/write any table directly.
--
-- No POLICY statements are added intentionally — the default with RLS
-- enabled and no policies is DENY ALL for non-superuser roles.

-- Internal / migration tracking
ALTER TABLE "public"."_prisma_migrations" ENABLE ROW LEVEL SECURITY;

-- Auth.js tables (contain OAuth tokens, session secrets)
ALTER TABLE "public"."User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Account" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."VerificationToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."MobileRefreshToken" ENABLE ROW LEVEL SECURITY;

-- Game data (reference tables)
ALTER TABLE "public"."Game" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Genre" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Platform" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Theme" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GameModeOption" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Company" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Franchise" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."IgdbCollection" ENABLE ROW LEVEL SECURITY;

-- Game join tables
ALTER TABLE "public"."GameGenre" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GamePlatform" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GameTheme" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GameModeEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GameDeveloper" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GamePublisher" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GameFranchise" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GameCollection" ENABLE ROW LEVEL SECURITY;

-- User activity / social
ALTER TABLE "public"."GameLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GameLogPlatform" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."PlaySession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Review" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."ReviewLike" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Comment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."CommentLike" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GameList" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GameListEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GameListLike" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Follow" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Activity" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Notification" ENABLE ROW LEVEL SECURITY;

-- Platform linking & achievements
ALTER TABLE "public"."PlatformAccount" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Achievement" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."UserAchievement" ENABLE ROW LEVEL SECURITY;
