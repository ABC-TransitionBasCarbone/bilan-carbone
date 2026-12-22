-- AlterTable
ALTER TABLE "common"."users" ADD COLUMN     "mfa_reminder_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP;
