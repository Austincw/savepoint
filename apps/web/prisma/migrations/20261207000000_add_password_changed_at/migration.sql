-- Sessions issued before this time are rejected (set by password reset)
ALTER TABLE "User" ADD COLUMN "passwordChangedAt" TIMESTAMP(3);
