-- DropIndex
DROP INDEX "bilan_carbone"."studies_organization_version_id_source_template_study_id_key";

-- CreateIndex
CREATE INDEX "studies_organization_version_id_source_template_study_id_idx" ON "bilan_carbone"."studies"("organization_version_id", "source_template_study_id");
