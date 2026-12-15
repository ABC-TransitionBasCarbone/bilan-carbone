CREATE TYPE "bilan_carbone"."MessageBannerSeverity" AS ENUM ('INFO', 'SUCCESS', 'WARNING', 'ERROR');

ALTER TABLE "bilan_carbone"."message_banners"
ADD COLUMN "severity" "bilan_carbone"."MessageBannerSeverity" NOT NULL DEFAULT 'INFO';
