BEGIN;

CREATE TYPE "common"."MessageBannerSeverity" AS ENUM ('INFO', 'SUCCESS', 'WARNING', 'ERROR');
ALTER TABLE "bilan_carbone"."message_banners" SET SCHEMA "common";
ALTER TABLE "common"."message_banners"
ADD COLUMN "severity" "common"."MessageBannerSeverity" NOT NULL DEFAULT 'INFO';

COMMIT;
