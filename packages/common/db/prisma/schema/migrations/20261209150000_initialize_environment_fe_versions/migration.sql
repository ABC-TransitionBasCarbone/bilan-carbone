INSERT INTO "bilan_carbone"."environment_default_emission_factor_versions" ("environment", "source", "import_version_id")
SELECT environment."environment", latest."source", latest."id"
FROM (
    VALUES
        ('BC'::"common"."Environment"),
        ('TILT'::"common"."Environment"),
        ('COURSE_BC'::"common"."Environment"),
        ('COURSE_TILT'::"common"."Environment")
) AS environment("environment")
CROSS JOIN (
    SELECT DISTINCT ON ("source") "id", "source"
    FROM "bilan_carbone"."emission_factor_import_version"
    WHERE "source" IN ('BaseEmpreinte', 'Legifrance', 'NegaOctet', 'AIB', 'GIEC', 'ABC', 'ADEME')
    ORDER BY "source", "created_at" DESC, "id" DESC
) AS latest
ON CONFLICT ("environment", "source") DO NOTHING;
