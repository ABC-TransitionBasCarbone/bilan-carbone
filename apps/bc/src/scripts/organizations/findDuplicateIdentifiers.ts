import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { getDuplicateIdentifiers } from './findDuplicateIdentifiers.utils'

const findDuplicateIdentifiers = async () => {
  const organizations = await prismaClient.organization.findMany({
    where: {
      OR: [{ wordpressId: { not: null } }, { siret: { not: null } }, { rna: { not: null } }, { siren: { not: null } }],
    },
    select: { id: true, name: true, wordpressId: true, siret: true, rna: true, siren: true },
  })
  const duplicates = getDuplicateIdentifiers(organizations)

  if (duplicates.length === 0) {
    console.log('No duplicate organization identifiers found.')
    return
  }

  console.table(duplicates)
  process.exitCode = 1
}

findDuplicateIdentifiers()
  .catch((error: unknown) => {
    console.error('Failed to find duplicate organization identifiers:', error)
    process.exitCode = 1
  })
  .finally(() => prismaClient.$disconnect())
