import type { PrismaClient } from '@abc-transitionbascarbone/common/db'
import { RoleMip, UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import { createDeleteUserIdentity } from '../../../../packages/common/db/prisma/seed/deleteUser'
import mipModel, { mipSeedResponses } from '../../src/lib/publicodes/mip-model-seed'

export const createDeleteUserMipData = async (prisma: PrismaClient) => {
  const identity = await createDeleteUserIdentity(prisma)
  const modelCampaign = await prisma.modelCampaign.create({
    data: { name: 'Test Model Campaign - suppression', model: mipModel },
  })
  const version = await prisma.organizationVersionMip.create({
    data: {
      organizationId: identity.organization.id,
      name: 'Test suppression utilisateur',
      modelCampaignId: modelCampaign.id,
    },
  })
  const account = await prisma.accountMip.create({
    data: {
      userId: identity.user.id,
      organizationVersionMipId: version.id,
      status: UserStatus.ACTIVE,
      role: RoleMip.ADMIN,
    },
  })
  const successorAccount = await prisma.accountMip.create({
    data: {
      userId: identity.successor.id,
      organizationVersionMipId: version.id,
      status: UserStatus.ACTIVE,
      role: RoleMip.ADMIN,
    },
  })
  await prisma.campaign.create({
    data: {
      name: 'Suppression - campagne partagée',
      modelCampaignId: modelCampaign.id,
      createdById: account.id,
      responses: { create: mipSeedResponses.map((response) => ({ answers: JSON.stringify(response) })) },
      allowedAccounts: { create: [{ accountMipId: account.id }, { accountMipId: successorAccount.id }] },
    },
  })
}
