-- CreateTable
CREATE TABLE "bilan_carbone"."environment_default_emission_factor_versions" (
    "environment" "common"."Environment" NOT NULL,
    "source" "bilan_carbone"."Import" NOT NULL,
    "import_version_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "environment_default_emission_factor_versions_pkey" PRIMARY KEY ("environment","source")
);

-- AddForeignKey
ALTER TABLE "bilan_carbone"."environment_default_emission_factor_versions" ADD CONSTRAINT "environment_default_emission_factor_versions_import_versio_fkey" FOREIGN KEY ("import_version_id") REFERENCES "bilan_carbone"."emission_factor_import_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
