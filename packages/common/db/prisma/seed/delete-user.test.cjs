const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const test = require('node:test')
const { Client } = require('pg')

const source = readFileSync(join(__dirname, 'delete-user-dbeaver.sql'), 'utf8')
const email = 'delete-user-test@yopmail.com'
const successorEmail = 'delete-user-successor@yopmail.com'
const url = process.env.DELETE_USER_TEST_DATABASE_URL

const isIsolatedDatabase = (connectionString, confirmed) => {
  const parsed = new URL(connectionString)
  return (
    confirmed === 'true' &&
    ['postgres:', 'postgresql:'].includes(parsed.protocol) &&
    ['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsed.hostname) &&
    parsed.search === '' &&
    /(?:^|[_-])test$/i.test(parsed.pathname.slice(1))
  )
}

const deleteBlock = (confirmed) => {
  const match = source.match(/DO \$delete_user\$[\s\S]*?\$delete_user\$;/g)
  assert.equal(match?.length, 1)
  const original = 'confirmer_suppression constant boolean := false;'
  assert.equal(match[0].split(original).length, 2)
  return confirmed ? match[0].replace(original, 'confirmer_suppression constant boolean := true;') : match[0]
}

const getFixture = async (client) => {
  const { rows } = await client.query(
    `SELECT u.id AS user_id, a.id AS account_id, m.id AS mip_id,
            a.organization_version_id AS version_id, v."organizationId" AS organization_id,
            successor.id AS successor_account_id, successor_mip.id AS successor_mip_id,
            s.id AS study_id, c.id AS campaign_id, c.model_campaign_id
     FROM common.users u
     JOIN bilan_carbone.accounts a ON a.user_id = u.id AND a.environment = 'BC'
     JOIN bilan_carbone.organization_versions v ON v.id = a.organization_version_id
     JOIN mip.accounts_mip m ON m.user_id = u.id
     JOIN common.users next_user ON next_user.email = $2
     JOIN bilan_carbone.accounts successor ON successor.user_id = next_user.id
       AND successor.organization_version_id = a.organization_version_id
     JOIN mip.accounts_mip successor_mip ON successor_mip.user_id = next_user.id
       AND successor_mip.organization_version_mip_id = m.organization_version_mip_id
     JOIN bilan_carbone.studies s ON s.created_by_account_id = a.id AND s.name = 'Suppression - étude partagée'
     JOIN mip.campaigns c ON c.created_by_account_mip_id = m.id AND c.name = 'Suppression - campagne partagée'
     WHERE u.email = $1`,
    [email, successorEmail],
  )
  assert.equal(rows.length, 1, 'Le jeu de données BC+ et MIP doit être présent dans la même base')
  return rows[0]
}

const withTransaction = async (client, run) => {
  await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE')
  try {
    await run(await getFixture(client))
  } finally {
    await client.query('ROLLBACK')
  }
}

test('database guard requires an explicit local test database', () => {
  assert.equal(isIsolatedDatabase('postgresql://localhost/app_test', 'true'), true)
  assert.equal(isIsolatedDatabase('postgresql://localhost/app_test', undefined), false)
  assert.equal(isIsolatedDatabase('postgresql://localhost/app', 'true'), false)
  assert.equal(isIsolatedDatabase('postgresql://example.com/app_test', 'true'), false)
  assert.equal(isIsolatedDatabase('postgresql://localhost/app_test?host=example.com', 'true'), false)
})

test('script execution requires explicit confirmation', () => {
  assert.match(deleteBlock(false), /confirmer_suppression constant boolean := false;/)
  assert.match(deleteBlock(true), /confirmer_suppression constant boolean := true;/)
  assert.match(source, /ROLLBACK;\s*$/)
})

test(
  'delete user script preserves shared data and removes exclusive data',
  { skip: !url && 'Base de test non fournie' },
  async (t) => {
    assert.ok(isIsolatedDatabase(url, process.env.DELETE_USER_TEST_DATABASE_ISOLATED), 'Base isolée non confirmée')
    const client = new Client({ connectionString: url })
    await client.connect()
    try {
      const database = await client.query('SELECT current_database() AS name')
      assert.equal(database.rows[0].name, new URL(url).pathname.slice(1))

      await t.test('dry run rolls back all mutations', () =>
        withTransaction(client, async (fixture) => {
          await client.query(deleteBlock(false))
          assert.deepEqual(await getFixture(client), fixture)
          const { rows } = await client.query(
            `SELECT count(*)::int AS count FROM bilan_carbone.transition_plans WHERE study_id = $1`,
            [fixture.study_id],
          )
          assert.equal(rows[0].count, 1)
        }),
      )

      await t.test('transfers shared objects and removes the account references', () =>
        withTransaction(client, async (f) => {
          await client.query(deleteBlock(true))
          const { rows } = await client.query(
            `SELECT
            (SELECT count(*)::int FROM common.users WHERE id = $1) AS users,
            (SELECT count(*)::int FROM bilan_carbone.accounts WHERE id = $2) AS accounts,
            (SELECT count(*)::int FROM mip.accounts_mip WHERE id = $3) AS mip_accounts,
            (SELECT count(*)::int FROM common.organizations WHERE id = $4) AS organizations,
            (SELECT count(*)::int FROM bilan_carbone.studies WHERE id = $5 AND created_by_account_id = $6) AS studies,
            (SELECT count(*)::int FROM bilan_carbone.documents WHERE study_id = $5 AND uploader_account_id = $6) AS documents,
            (SELECT count(*)::int FROM bilan_carbone.study_emission_sources WHERE study_id = $5 AND last_editor_account_id IS NULL) AS sources,
            (SELECT count(*)::int FROM bilan_carbone."StudyComment" WHERE study_id = $5 AND author_account_id = $2) AS deleted_comments,
            (SELECT count(*)::int FROM bilan_carbone."StudyComment" WHERE study_id = $5 AND author_account_id = $6 AND validated_by_account_id IS NULL) AS comments,
            (SELECT count(*)::int FROM bilan_carbone.users_on_study WHERE account_id = $2) AS memberships,
            (SELECT count(*)::int FROM bilan_carbone.contributors WHERE account_id = $2) AS contributors,
            (SELECT count(*)::int FROM bilan_carbone.user_application_settings WHERE account_id = $2) AS settings,
            (SELECT count(*)::int FROM bilan_carbone.user_checked_steps WHERE account_id = $2) AS steps,
            (SELECT count(*)::int FROM bilan_carbone.organization_versions WHERE id = $7 AND onboarder_id IS NULL) AS versions,
            (SELECT count(*)::int FROM bilan_carbone.transition_plans WHERE study_id = $5) AS plans,
            (SELECT count(*)::int FROM bilan_carbone.actions a JOIN bilan_carbone.transition_plans p ON p.id = a.transition_plan_id WHERE p.study_id = $5) AS actions,
            (SELECT count(*)::int FROM bilan_carbone.objectives o JOIN bilan_carbone.trajectories t ON t.id = o.trajectory_id JOIN bilan_carbone.transition_plans p ON p.id = t.transition_plan_id WHERE p.study_id = $5) AS objectives,
            (SELECT count(*)::int FROM mip.campaigns WHERE id = $8 AND created_by_account_mip_id = $9) AS campaigns,
            (SELECT count(*)::int FROM mip.responses WHERE campaign_id = $8) AS responses,
            (SELECT count(*)::int FROM mip.accounts_on_campaign WHERE account_mip_id = $3) AS campaign_memberships`,
            [
              f.user_id,
              f.account_id,
              f.mip_id,
              f.organization_id,
              f.study_id,
              f.successor_account_id,
              f.version_id,
              f.campaign_id,
              f.successor_mip_id,
            ],
          )
          assert.deepEqual(rows[0], {
            users: 0,
            accounts: 0,
            mip_accounts: 0,
            organizations: 1,
            studies: 1,
            documents: 1,
            sources: 1,
            deleted_comments: 0,
            comments: 1,
            memberships: 0,
            contributors: 0,
            settings: 0,
            steps: 0,
            versions: 1,
            plans: 1,
            actions: 1,
            objectives: 1,
            campaigns: 1,
            responses: rows[0].responses,
            campaign_memberships: 0,
          })
          assert.ok(rows[0].responses > 0)
        }),
      )

      await t.test('refuses to delete when a retained study has no successor', () =>
        withTransaction(client, async (f) => {
          await client.query('DELETE FROM bilan_carbone.users_on_study WHERE study_id = $1 AND account_id = $2', [
            f.study_id,
            f.successor_account_id,
          ])
          await client.query('SAVEPOINT before_delete')
          await assert.rejects(client.query(deleteBlock(true)), /études conservées sans repreneur explicite/)
          await client.query('ROLLBACK TO SAVEPOINT before_delete')
          assert.equal((await getFixture(client)).user_id, f.user_id)
        }),
      )

      await t.test('refuses to delete when a retained campaign has no successor', () =>
        withTransaction(client, async (f) => {
          await client.query('DELETE FROM mip.accounts_on_campaign WHERE stcampaignd = $1 AND account_mip_id = $2', [
            f.campaign_id,
            f.successor_mip_id,
          ])
          await client.query('SAVEPOINT before_delete')
          await assert.rejects(client.query(deleteBlock(true)), /campagnes conservées sans repreneur explicite/)
          await client.query('ROLLBACK TO SAVEPOINT before_delete')
          assert.equal((await getFixture(client)).user_id, f.user_id)
        }),
      )

      await t.test('removes an exclusive study and campaign with their responses', () =>
        withTransaction(client, async (f) => {
          const [organizationId, versionId, accountId, studyId, mipVersionId, campaignId, responseId] = Array.from(
            { length: 7 },
            randomUUID,
          )
          await client.query('INSERT INTO common.organizations (id, name, updated_at) VALUES ($1, $2, now())', [
            organizationId,
            'Test exclusif',
          ])
          await client.query(
            `INSERT INTO bilan_carbone.organization_versions (id, "organizationId", environment, updated_at)
           VALUES ($1, $2, 'TILT', now())`,
            [versionId, organizationId],
          )
          await client.query(
            `INSERT INTO bilan_carbone.accounts (id, user_id, organization_version_id, environment, role, status, updated_at)
           VALUES ($1, $2, $3, 'TILT', 'ADMIN', 'ACTIVE', now())`,
            [accountId, f.user_id, versionId],
          )
          await client.query(
            `INSERT INTO bilan_carbone.studies
           (id, name, created_by_account_id, organization_version_id, is_public, start_date, end_date, level, updated_at)
           VALUES ($1, 'Étude exclusive', $2, $3, false, '2024-01-01', '2024-12-31', 'Initial', now())`,
            [studyId, accountId, versionId],
          )
          await client.query(
            `INSERT INTO mip.organization_versions_mip (id, name, organization_id, updated_at)
           VALUES ($1, 'Test exclusif', $2, now())`,
            [mipVersionId, organizationId],
          )
          await client.query('UPDATE mip.accounts_mip SET organization_version_mip_id = $1 WHERE id = $2', [
            mipVersionId,
            f.mip_id,
          ])
          await client.query(
            `INSERT INTO mip.campaigns (id, name, model_campaign_id, created_by_account_mip_id, updated_at)
           VALUES ($1, 'Campagne exclusive', $2, $3, now())`,
            [campaignId, f.model_campaign_id, f.mip_id],
          )
          await client.query(
            `INSERT INTO mip.responses (id, campaign_id, answers, updated_at) VALUES ($1, $2, '{}'::jsonb, now())`,
            [responseId, campaignId],
          )
          await client.query(deleteBlock(true))
          const { rows } = await client.query(
            `SELECT (SELECT count(*)::int FROM bilan_carbone.studies WHERE id = $1) AS studies,
                  (SELECT count(*)::int FROM mip.campaigns WHERE id = $2) AS campaigns,
                  (SELECT count(*)::int FROM mip.responses WHERE id = $3) AS responses`,
            [studyId, campaignId, responseId],
          )
          assert.deepEqual(rows[0], { studies: 0, campaigns: 0, responses: 0 })
        }),
      )
    } finally {
      await client.end()
    }
  },
)
