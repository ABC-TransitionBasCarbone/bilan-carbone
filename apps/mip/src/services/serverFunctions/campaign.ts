'use server'

import { getAccountMipFromUserOrganization } from '@/db/accountMip'
import { getAllOrganizationVersionMipCampaigns, syncCampaigns, updateModelCampaign } from '@/db/campaign'
import { getOrgNameByOrgVersionMipId } from '@/db/organization'
import { UpdateModelCampaignCommand } from '@/services/serverFunctions/modelCampaign.command'
import { withServerResponse } from '@/utils/serverResponse'
import { isAdmin } from '@/utils/user'
import { Role } from '@abc-transitionbascarbone/common/db/enums'
import { sendCampaignCreatedByCollaboratorEmail } from '@abc-transitionbascarbone/common/services/email/email'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { hasInvalidTrajectoryReductionRates } from '@abc-transitionbascarbone/common/utils/trajectory'
import { auth } from '../auth'
import { UpdateCampaignCommand } from './campaign.command'
import { UpdateModelCampaignCommandValidation } from './modelCampaign.command'

export const updateModelCampaignCommand = async (command: UpdateModelCampaignCommand) =>
  withServerResponse('updateModelCampaignCommand', async () => {
    const session = await auth()
    if (!session || session.user.role !== Role.SUPER_ADMIN) {
      console.error('updateModelCampaignCommand: NOT_AUTHORIZED', {
        role: session?.user.role,
        accountMipId: session?.user.accountMipId,
        organizationVersionMipId: session?.user.organizationVersionMipId,
      })
      throw new Error(NOT_AUTHORIZED)
    }
    const validatedCommand = UpdateModelCampaignCommandValidation.parse(command)
    const invalidModelCampaign = validatedCommand.modelCampaigns.find(({ model }) =>
      hasInvalidTrajectoryReductionRates(model),
    )
    if (invalidModelCampaign) {
      console.error('updateModelCampaignCommand: invalid trajectory reduction rates', {
        modelCampaignId: invalidModelCampaign.id,
      })
      throw new Error('invalidTrajectoryReductionRates')
    }
    await updateModelCampaign(validatedCommand)
  })

export const updateCampaignCommand = async (command: UpdateCampaignCommand) =>
  withServerResponse('updateCampaignCommand', async () => {
    const session = await auth()
    if (!session) {
      console.error('updateCampaignCommand: NOT_AUTHORIZED missing session')
      throw new Error(NOT_AUTHORIZED)
    }

    const userIsAdmin = isAdmin(session.user.role)

    const hasUnauthorizedCampaigns =
      !userIsAdmin &&
      command.campaigns.some(
        (campaign) => !campaign.allowedAccounts.some((accountId) => accountId === session.user.accountMipId),
      )
    if (hasUnauthorizedCampaigns) {
      console.error('updateCampaignCommand: NOT_AUTHORIZED unauthorized campaign access', {
        accountMipId: session.user.accountMipId,
        organizationVersionMipId: session.user.organizationVersionMipId,
      })
      throw new Error(NOT_AUTHORIZED)
    }

    const organizationCampaigns = await getAllOrganizationVersionMipCampaigns(session.user.organizationVersionMipId)
    const organizationCampaignIds = new Set(organizationCampaigns.map((campaign) => campaign.id))
    const createdCampaignNames = command.campaigns
      .filter((campaign) => !organizationCampaignIds.has(campaign.id))
      .map((campaign) => campaign.name)

    await syncCampaigns(command, session.user.accountMipId, session.user.organizationVersionMipId, userIsAdmin)

    if (!userIsAdmin && createdCampaignNames.length > 0) {
      const organizationName = await getOrgNameByOrgVersionMipId(session.user.organizationVersionMipId)
      const organizationMembers = await getAccountMipFromUserOrganization(session.user)
      const adminEmails = Array.from(
        new Set(
          organizationMembers.filter((member) => isAdmin(member.role)).map((member) => member.user.email.toLowerCase()),
        ),
      )

      if (adminEmails.length > 0) {
        const creatorName = `${session.user.firstName} ${session.user.lastName}`.trim() || session.user.email
        try {
          await sendCampaignCreatedByCollaboratorEmail(
            adminEmails,
            creatorName,
            createdCampaignNames,
            organizationName || '',
          )
        } catch (error) {
          console.error('updateCampaignCommand: failed to notify admins', {
            accountMipId: session.user.accountMipId,
            organizationVersionMipId: session.user.organizationVersionMipId,
            createdCampaignNames,
            error,
          })
        }
      }
    }
  })
