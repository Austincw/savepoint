-- AlterTable: comments can be tagged as containing spoilers (existing comments stay untagged)
ALTER TABLE "Comment" ADD COLUMN "hasSpoilers" BOOLEAN NOT NULL DEFAULT false;
