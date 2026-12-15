import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { getOrganizationWordpressId } from '../../utils/organizationIdentifier'
import { getDuplicateWordpressIds } from './findDuplicateIdentifiers.utils'

export const fillMissingWordpressIds = async () => {
  const organizations = await prismaClient.organization.findMany({
    select: { id: true, name: true, wordpressId: true, siret: true, rna: true, siren: true },
  })
  const duplicates = getDuplicateWordpressIds(organizations)
  if (duplicates.length) {
    console.table(duplicates)
    throw new Error('Duplicate current or proposed wordpressId values must be resolved first.')
  }

  let updated = 0
  for (const organization of organizations) {
    if (organization.wordpressId) {
      continue
    }
    const wordpressId = getOrganizationWordpressId(organization)
    if (!wordpressId) {
      continue
    }
    const result = await prismaClient.organization.updateMany({
      where: { id: organization.id, wordpressId: organization.wordpressId },
      data: { wordpressId },
    })
    if (result.count !== 1) {
      throw new Error(`Organization ${organization.id} changed during backfill; ${updated} updates already applied.`)
    }
    updated += result.count
  }
  return updated
}
