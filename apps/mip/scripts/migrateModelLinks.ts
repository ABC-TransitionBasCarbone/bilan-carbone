import { Prisma, PrismaClient } from '@abc-transitionbascarbone/common/db'
import { PrismaPg } from '@prisma/adapter-pg'
import { convertModelDescriptions } from './convertLegacyLinks'

const args = process.argv.slice(2)
if (args.length > 1 || (args.length === 1 && args[0] !== '--apply')) {
  throw new Error('Usage: tsx scripts/migrateModelLinks.ts [--apply]')
}
if (!process.env.POSTGRES_PRISMA_URL) {
  throw new Error('POSTGRES_PRISMA_URL is required')
}

const apply = args[0] === '--apply'
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.POSTGRES_PRISMA_URL }) })

const migrate = async (client: Prisma.TransactionClient) => {
  const models = await client.modelCampaign.findMany({ select: { id: true, model: true } })
  const updates = models.flatMap(({ id, model }) => {
    let converted: Prisma.JsonValue
    try {
      converted = convertModelDescriptions(model)
    } catch (error) {
      throw new Error(`Cannot migrate model ${id}`, { cause: error })
    }
    if (JSON.stringify(converted) === JSON.stringify(model)) {
      return []
    }
    if (converted === null) {
      throw new Error(`Cannot migrate model ${id}: the model is null`)
    }
    return [{ id, model: converted }]
  })

  if (apply) {
    for (const { id, model } of updates) {
      await client.modelCampaign.update({ where: { id }, data: { model } })
    }
  }
  return { updated: updates.length, total: models.length }
}

const main = async () => {
  try {
    const result = apply
      ? await prisma.$transaction(migrate, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
          timeout: 120000,
        })
      : await migrate(prisma)
    console.log(`${apply ? 'Updated' : 'Would update'} ${result.updated} of ${result.total} campaign models`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  console.error('Model link migration failed', error)
  process.exitCode = 1
})
