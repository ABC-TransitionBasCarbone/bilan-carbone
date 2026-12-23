-- AlterTable
ALTER TABLE "common"."user_mfa" ADD COLUMN     "setup_attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "setup_attempts_until" TIMESTAMP(3);
