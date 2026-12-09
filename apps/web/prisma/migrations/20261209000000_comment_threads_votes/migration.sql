-- Comment threads (one level of replies) and signed votes.
-- CommentLike had no API or UI, so it is replaced rather than migrated; this fails
-- loudly if anyone ever wrote to it.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "CommentLike") THEN
    RAISE EXCEPTION 'CommentLike is not empty; refusing to drop it';
  END IF;
END $$;

ALTER TYPE "NotificationType" ADD VALUE 'COMMENT_REPLIED';

DROP TABLE "CommentLike";

ALTER TABLE "Comment"
  ADD COLUMN "parentId" TEXT,
  ADD COLUMN "score" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "CommentVote" (
    "userId" TEXT NOT NULL,
    "commentId" TEXT NOT NULL,
    "value" SMALLINT NOT NULL,
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommentVote_pkey" PRIMARY KEY ("userId","commentId"),
    CONSTRAINT "CommentVote_value_check" CHECK ("value" IN (-1, 0, 1))
);

CREATE INDEX "CommentVote_commentId_idx" ON "CommentVote"("commentId");
CREATE INDEX "Comment_parentId_idx" ON "Comment"("parentId");
CREATE INDEX "Comment_reviewId_parentId_createdAt_idx" ON "Comment"("reviewId", "parentId", "createdAt");

ALTER TABLE "Comment" ADD CONSTRAINT "Comment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CommentVote" ADD CONSTRAINT "CommentVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CommentVote" ADD CONSTRAINT "CommentVote_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS: same posture as the rest of the schema. No policy = no direct PostgREST access.
-- Who voted on what stays private; Prisma (superuser) bypasses RLS.
ALTER TABLE "public"."CommentVote" ENABLE ROW LEVEL SECURITY;
