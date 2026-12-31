-- AlterTable
ALTER TABLE "common"."user_mfa" ADD COLUMN     "last_login_counter" INTEGER,
ADD COLUMN     "login_attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "login_attempts_until" TIMESTAMP(3);
