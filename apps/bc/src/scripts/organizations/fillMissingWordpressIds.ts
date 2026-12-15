import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { fillMissingWordpressIds } from './fillMissingWordpressIds.utils'

fillMissingWordpressIds()
  .then((updated) => console.log(`Updated ${updated} organizations.`))
  .catch((error: unknown) => {
    console.error('Failed to fill missing wordpressId values; some updates may already have been applied:', error)
    process.exitCode = 1
  })
  .finally(() => prismaClient.$disconnect())
