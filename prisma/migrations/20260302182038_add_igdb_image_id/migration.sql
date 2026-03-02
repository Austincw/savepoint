-- DropIndex
DROP INDEX "Game_title_trgm_idx";

-- AlterTable
ALTER TABLE "Game" ADD COLUMN     "igdbImageId" TEXT;
