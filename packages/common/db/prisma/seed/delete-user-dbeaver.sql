-- DBeaver / PostgreSQL : suppression d'un utilisateur BC+ et MIP.
--
-- 1. Utiliser une connexion de test, désactiver l'auto-commit et sélectionner
--    l'isolation SERIALIZABLE dans DBeaver avant de commencer la transaction.
--    Terminer toute transaction précédente avant d'exécuter le script.
-- 2. Vérifier l'adresse ci-dessous, puis exécuter TOUT le script sur une seule
--    connexion (Exécuter le script, pas seulement la requête sélectionnée).
-- 3. Consulter les NOTICE dans la sortie du serveur et les erreurs éventuelles.
-- 4. Par défaut, le dry run annule les mutations même si l'instruction
--    ROLLBACK finale n'est pas exécutée.
-- 5. Après validation sur base isolée et revue des données, pour supprimer :
--    passer confirmer_suppression à true et exécuter uniquement BEGIN et DO.
--    Vérifier les NOTICE, puis exécuter manuellement COMMIT ou ROLLBACK.
--    Ne jamais faire cela si l'auto-commit est activé : la suppression pourrait
--    être validée avant la vérification.
--
-- Le dry run exécute les mutations avant de les annuler. Il peut prendre des
-- verrous et déclencher des effets externes non transactionnels. Les fichiers
-- du stockage doivent être traités séparément. En cas d'erreur, ROLLBACK annule
-- toutes les modifications non validées de la transaction courante.
-- Par précaution, les études avec sites, tags, actions, transition plans,
-- templates ou liens de correction sont conservées. Sans autre membre explicite
-- pour reprendre une étude ou campagne conservée, le script s'arrête.
-- Les reprises automatiques peuvent modifier les droits du nouveau créateur.
--
-- Test d'intégration : fournir DELETE_USER_TEST_DATABASE_URL vers une base
-- locale isolée dont le nom finit par _test, initialisée avec les deux seeds,
-- puis lancer DELETE_USER_TEST_DATABASE_ISOLATED=true node --test
-- packages/common/db/prisma/seed/delete-user.test.cjs depuis la racine.
--
BEGIN ISOLATION LEVEL SERIALIZABLE;

DO $delete_user$
DECLARE
  target_email constant text := 'delete-user-test@yopmail.com';
  confirmer_suppression constant boolean := false;
  item record;
  nb_users integer;
-- Le sous-bloc est annulé à la fin du dry run, indépendamment du client.
BEGIN
  IF current_setting('transaction_isolation') <> 'serializable' THEN
    RAISE EXCEPTION 'Transaction SERIALIZABLE requise. Effectuer un ROLLBACK puis relancer.';
  END IF;

  BEGIN
    CREATE TEMP TABLE t_user ON COMMIT DROP AS
      SELECT id, email FROM common.users WHERE lower(email) = lower(target_email);

    SELECT count(*) INTO nb_users FROM t_user;
    IF nb_users <> 1 THEN
      RAISE EXCEPTION 'Arrêt : % utilisateur(s) pour cet email ; un seul est requis.', nb_users;
    END IF;

    CREATE TEMP TABLE t_acc ON COMMIT DROP AS
      SELECT id, organization_version_id, environment, role, status
      FROM bilan_carbone.accounts WHERE user_id IN (SELECT id FROM t_user);

    CREATE TEMP TABLE t_mip ON COMMIT DROP AS
      SELECT id, organization_version_mip_id, role, status
      FROM mip.accounts_mip WHERE user_id IN (SELECT id FROM t_user);

    CREATE TEMP TABLE t_study_member ON COMMIT DROP AS
      SELECT id AS study_id, created_by_account_id AS account_id, 4 AS priority FROM bilan_carbone.studies
      UNION ALL
      SELECT study_id, account_id,
             CASE role::text WHEN 'Validator' THEN 1 WHEN 'Editor' THEN 2 ELSE 3 END
      FROM bilan_carbone.users_on_study
      UNION ALL
      SELECT study_id, account_id, 5 FROM bilan_carbone.contributors;

    CREATE TEMP TABLE t_study ON COMMIT DROP AS
      SELECT s.id,
             bool_and(m.account_id IN (SELECT id FROM t_acc))
               AND NOT s.is_public
               AND NOT EXISTS (
                 SELECT 1
                 FROM bilan_carbone.organization_versions org
                 JOIN bilan_carbone.accounts a
                   ON a.organization_version_id IN (org.id, org.parent_id)
                   OR a.organization_version_id IN (
                     SELECT child.id FROM bilan_carbone.organization_versions child WHERE child.parent_id = org.id
                   )
                 WHERE org.id = s.organization_version_id AND a.id NOT IN (SELECT id FROM t_acc)
               )
               AND NOT EXISTS (SELECT 1 FROM bilan_carbone.study_templates st WHERE st.study_id = s.id)
               AND NOT EXISTS (SELECT 1 FROM bilan_carbone.transition_plans p WHERE p.study_id = s.id)
               AND NOT EXISTS (SELECT 1 FROM bilan_carbone.transition_plan_studies p WHERE p.study_id = s.id)
               AND NOT EXISTS (
                 SELECT 1 FROM bilan_carbone.study_correction_deliveries d
                 WHERE d.source_study_id = s.id OR d.copied_study_id = s.id
               )
               AND s.source_template_study_id IS NULL
               AND NOT EXISTS (
                 SELECT 1 FROM bilan_carbone.studies copy WHERE copy.source_template_study_id = s.id
               )
               AND NOT EXISTS (SELECT 1 FROM bilan_carbone.study_sites site WHERE site.study_id = s.id)
               AND NOT EXISTS (SELECT 1 FROM bilan_carbone.study_tag_families f WHERE f.study_id = s.id)
               AND NOT EXISTS (SELECT 1 FROM bilan_carbone."EngagementAction" e WHERE e.study_id = s.id)
               AS to_delete
      FROM bilan_carbone.studies s
      JOIN t_study_member m ON m.study_id = s.id
      GROUP BY s.id
      HAVING bool_or(m.account_id IN (SELECT id FROM t_acc));

    CREATE TEMP TABLE t_del ON COMMIT DROP AS SELECT id FROM t_study WHERE to_delete;

    CREATE TEMP TABLE t_campaign_member ON COMMIT DROP AS
      SELECT id AS campaign_id, created_by_account_mip_id AS account_id FROM mip.campaigns
      UNION ALL
      SELECT stcampaignd, account_mip_id FROM mip.accounts_on_campaign;

    CREATE TEMP TABLE t_campaign ON COMMIT DROP AS
      SELECT c.id,
             bool_and(m.account_id IN (SELECT id FROM t_mip))
               AND NOT EXISTS (
                 SELECT 1 FROM mip.accounts_mip other
                 JOIN mip.accounts_mip creator ON creator.id = c.created_by_account_mip_id
                 WHERE other.organization_version_mip_id = creator.organization_version_mip_id
                   AND other.id NOT IN (SELECT id FROM t_mip)
               ) AS to_delete
      FROM mip.campaigns c
      JOIN t_campaign_member m ON m.campaign_id = c.id
      GROUP BY c.id
      HAVING bool_or(m.account_id IN (SELECT id FROM t_mip));

    FOR item IN SELECT id, email FROM t_user LOOP
      RAISE NOTICE 'Utilisateur : %', row_to_json(item);
    END LOOP;
    FOR item IN SELECT * FROM t_acc LOOP
      RAISE NOTICE 'Compte BC+ : %', row_to_json(item);
    END LOOP;
    FOR item IN SELECT * FROM t_mip LOOP
      RAISE NOTICE 'Compte MIP : %', row_to_json(item);
    END LOOP;
    FOR item IN
      SELECT s.id, s.name, s.is_public, s.organization_version_id, t.to_delete
      FROM t_study t JOIN bilan_carbone.studies s USING (id)
    LOOP
      RAISE NOTICE 'Étude : %', row_to_json(item);
    END LOOP;
    FOR item IN
      SELECT c.id, c.name, t.to_delete FROM t_campaign t JOIN mip.campaigns c USING (id)
    LOOP
      RAISE NOTICE 'Campagne : %', row_to_json(item);
    END LOOP;
    FOR item IN
      SELECT bucket_key, name FROM bilan_carbone.documents WHERE study_id IN (SELECT id FROM t_del)
    LOOP
      RAISE NOTICE 'Fichier à traiter séparément : %', row_to_json(item);
    END LOOP;
    FOR item IN
      SELECT DISTINCT a.organization_version_id
      FROM t_acc a
      WHERE a.organization_version_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM bilan_carbone.accounts other
          WHERE other.organization_version_id = a.organization_version_id
            AND other.id NOT IN (SELECT id FROM t_acc)
        )
    LOOP
      RAISE NOTICE 'Organisation BC+ conservée sans compte : %', row_to_json(item);
    END LOOP;
    FOR item IN
      SELECT DISTINCT a.organization_version_mip_id
      FROM t_mip a
      WHERE a.organization_version_mip_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM mip.accounts_mip other
          WHERE other.organization_version_mip_id = a.organization_version_mip_id
            AND other.id NOT IN (SELECT id FROM t_mip)
        )
    LOOP
      RAISE NOTICE 'Organisation MIP conservée sans compte : %', row_to_json(item);
    END LOOP;
    FOR item IN
      SELECT t.id
      FROM t_study t
      WHERE NOT t.to_delete
        AND NOT EXISTS (
          SELECT 1 FROM bilan_carbone.users_on_study u
          WHERE u.study_id = t.id AND u.role::text = 'Validator'
            AND u.account_id NOT IN (SELECT id FROM t_acc)
        )
    LOOP
      RAISE NOTICE 'Étude conservée sans Validator : %', row_to_json(item);
    END LOOP;

    FOR item IN
      SELECT s.id, s.name
      FROM bilan_carbone.studies s JOIN t_study t USING (id)
      WHERE NOT t.to_delete
        AND s.created_by_account_id IN (SELECT id FROM t_acc)
        AND NOT EXISTS (
          SELECT 1 FROM t_study_member m
          WHERE m.study_id = s.id AND m.account_id NOT IN (SELECT id FROM t_acc)
        )
    LOOP
      RAISE NOTICE 'Étude conservée sans repreneur explicite : %', row_to_json(item);
    END LOOP;
    IF FOUND THEN
      RAISE EXCEPTION 'Arrêt : attribuer manuellement les études conservées sans repreneur explicite.';
    END IF;

    FOR item IN
      SELECT c.id, c.name
      FROM mip.campaigns c JOIN t_campaign t USING (id)
      WHERE NOT t.to_delete
        AND c.created_by_account_mip_id IN (SELECT id FROM t_mip)
        AND NOT EXISTS (
          SELECT 1 FROM mip.accounts_on_campaign a
          WHERE a.stcampaignd = c.id AND a.account_mip_id NOT IN (SELECT id FROM t_mip)
        )
    LOOP
      RAISE NOTICE 'Campagne conservée sans repreneur explicite : %', row_to_json(item);
    END LOOP;
    IF FOUND THEN
      RAISE EXCEPTION 'Arrêt : attribuer manuellement les campagnes conservées sans repreneur explicite.';
    END IF;

    DELETE FROM bilan_carbone.study_correction_deliveries
      WHERE source_study_id IN (SELECT id FROM t_del) OR copied_study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone.study_templates WHERE study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone.users_on_study WHERE study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone.contributors WHERE study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone.study_emission_sources WHERE study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone.study_tag WHERE family_id IN (
      SELECT id FROM bilan_carbone.study_tag_families WHERE study_id IN (SELECT id FROM t_del));
    DELETE FROM bilan_carbone.study_tag_families WHERE study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone.opening_hours WHERE study_site_id IN (
      SELECT id FROM bilan_carbone.study_sites WHERE study_id IN (SELECT id FROM t_del));
    DELETE FROM bilan_carbone.documents WHERE study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone."StudyComment" WHERE study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone.study_emission_factor_versions WHERE study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone.study_exports WHERE study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone."EngagementAction" WHERE study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone.transition_plans WHERE study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone.study_sites WHERE study_id IN (SELECT id FROM t_del);
    DELETE FROM bilan_carbone.studies WHERE id IN (SELECT id FROM t_del);

    UPDATE bilan_carbone.studies s
    SET created_by_account_id = (
          SELECT m.account_id FROM t_study_member m
          WHERE m.study_id = s.id AND m.account_id NOT IN (SELECT id FROM t_acc)
          ORDER BY m.priority, m.account_id LIMIT 1
        ),
        updated_at = now()
    WHERE s.created_by_account_id IN (SELECT id FROM t_acc);

    UPDATE bilan_carbone.documents d
    SET uploader_account_id = s.created_by_account_id, updated_at = now()
    FROM bilan_carbone.studies s
    WHERE s.id = d.study_id AND d.uploader_account_id IN (SELECT id FROM t_acc);

    UPDATE bilan_carbone.study_emission_sources SET last_editor_account_id = NULL
      WHERE last_editor_account_id IN (SELECT id FROM t_acc);
    UPDATE bilan_carbone."StudyComment" SET validated_by_account_id = NULL
      WHERE validated_by_account_id IN (SELECT id FROM t_acc);
    DELETE FROM bilan_carbone."StudyComment" WHERE author_account_id IN (SELECT id FROM t_acc);
    DELETE FROM bilan_carbone.users_on_study WHERE account_id IN (SELECT id FROM t_acc);
    DELETE FROM bilan_carbone.contributors WHERE account_id IN (SELECT id FROM t_acc);

    DELETE FROM mip.responses WHERE campaign_id IN (SELECT id FROM t_campaign WHERE to_delete);
    DELETE FROM mip.accounts_on_campaign WHERE stcampaignd IN (SELECT id FROM t_campaign WHERE to_delete);
    DELETE FROM mip.campaigns WHERE id IN (SELECT id FROM t_campaign WHERE to_delete);

    UPDATE mip.campaigns c
    SET created_by_account_mip_id = (
          SELECT a.id FROM mip.accounts_on_campaign ac
          JOIN mip.accounts_mip a ON a.id = ac.account_mip_id
          WHERE ac.stcampaignd = c.id AND a.id NOT IN (SELECT id FROM t_mip)
          ORDER BY (a.role::text = 'ADMIN') DESC, ac.created_at, a.id LIMIT 1
        ),
        updated_at = now()
    WHERE c.created_by_account_mip_id IN (SELECT id FROM t_mip);

    DELETE FROM mip.accounts_on_campaign WHERE account_mip_id IN (SELECT id FROM t_mip);
    DELETE FROM bilan_carbone.user_application_settings WHERE account_id IN (SELECT id FROM t_acc);
    DELETE FROM bilan_carbone.user_checked_steps WHERE account_id IN (SELECT id FROM t_acc);
    UPDATE bilan_carbone.organization_versions SET onboarder_id = NULL WHERE onboarder_id IN (SELECT id FROM t_acc);
    UPDATE bilan_carbone.deactivable_features_statuses SET updated_by_account = NULL
      WHERE updated_by_account IN (SELECT id FROM t_acc);
    DELETE FROM bilan_carbone.accounts WHERE id IN (SELECT id FROM t_acc);
    DELETE FROM mip.accounts_mip WHERE id IN (SELECT id FROM t_mip);
    DELETE FROM common.users WHERE id IN (SELECT id FROM t_user);

    IF NOT confirmer_suppression THEN
      RAISE SQLSTATE 'P9999' USING MESSAGE = 'Fin du dry run';
    END IF;
    RAISE NOTICE 'Suppression en attente de COMMIT ou ROLLBACK.';
  EXCEPTION WHEN SQLSTATE 'P9999' THEN
    RAISE NOTICE 'DRY RUN : mutations annulées dans le sous-bloc.';
  END;
END
$delete_user$;

ROLLBACK;
