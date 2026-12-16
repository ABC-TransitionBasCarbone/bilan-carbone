import { getSourceLatestImportVersionId } from '@/db/study'
import { addSourceToStudies, getSourcesForEnv } from '@/services/importEmissionFactor/import'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { Environment, Import } from '@abc-transitionbascarbone/common/db/enums'

const sourcesToBackfill = [Import.ABC, Import.ADEME]

export const backfillSources = async () => {
  const configuredSources = await getSourcesForEnv(Environment.BC)
  const missingSources = sourcesToBackfill.filter((source) => !configuredSources.includes(source))
  if (missingSources.length > 0) {
    throw new Error(`Sources not configured for BC: ${missingSources.join(', ')}`)
  }

  await prismaClient.$transaction(
    async (transaction) => {
      for (const source of sourcesToBackfill) {
        if (!(await getSourceLatestImportVersionId(source, transaction))) {
          throw new Error(`No import version found for ${source}`)
        }
        await addSourceToStudies(source, transaction)
      }
    },
    { timeout: 20 * 60 * 1000 },
  )
}

if (require.main === module) {
  backfillSources()
    .then(() => console.log('sources backfill completed. Check logs for skipped training studies.'))
    .catch((error) => {
      console.error('ABC and ADEME source backfill failed:', error)
      process.exitCode = 1
    })
    .finally(() => prismaClient.$disconnect())
}
