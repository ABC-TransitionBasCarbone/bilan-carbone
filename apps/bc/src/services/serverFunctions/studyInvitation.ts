import 'server-only'

import type { MinimalStudyForRights } from '@/db/study'
import type { AccountWithUser } from '@/types/account.types'
import type { Organization } from '@abc-transitionbascarbone/common/db'
import { Environment, UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import {
  sendActiveUserOnStudyInvitationEmail,
  sendContributorInvitationEmail,
  sendNewContributorInvitationEmail,
  sendNewUserOnStudyInvitationEmail,
  sendPendingStudyInvitationApprovalEmail,
  sendUserOnStudyInvitationEmail,
} from '@abc-transitionbascarbone/common/services/email/email'
import { updateUserResetToken } from '@abc-transitionbascarbone/common/services/serverFunctions/user'
import { DAY } from '@abc-transitionbascarbone/common/utils'
import { STUDY_INVITATION_ACTIVATION_PURPOSE } from '@abc-transitionbascarbone/common/utils/userTokens'
import type { UserSession } from 'next-auth'

export const sendInvitation = async (
  email: string,
  study: MinimalStudyForRights,
  organization: Organization,
  creator: UserSession,
  roleOnStudy: string,
  env: Environment,
  existingAccount?: AccountWithUser,
  activeEnvs: Environment[] = [],
) => {
  const invitationEmail = existingAccount?.user.email.toLowerCase() ?? email.toLowerCase()

  if (existingAccount?.status === UserStatus.PENDING_REQUEST) {
    return sendPendingStudyInvitationApprovalEmail(
      invitationEmail,
      existingAccount.user.firstName,
      study.name,
      organization.name,
      env,
    )
  }

  if (activeEnvs.length) {
    if (!existingAccount) {
      throw new Error('An existing account is required for an active user invitation')
    }

    const token = await updateUserResetToken(invitationEmail, DAY, {
      accountId: existingAccount.id,
      purpose: STUDY_INVITATION_ACTIVATION_PURPOSE,
    })

    return sendActiveUserOnStudyInvitationEmail(
      invitationEmail,
      token,
      study.name,
      organization.name,
      `${creator.firstName} ${creator.lastName}`,
      roleOnStudy,
      env,
    )
  }

  if (existingAccount && existingAccount.status === UserStatus.ACTIVE) {
    return roleOnStudy
      ? sendUserOnStudyInvitationEmail(
          invitationEmail,
          study.name,
          study.id,
          organization.name,
          `${creator.firstName} ${creator.lastName}`,
          existingAccount.user.firstName,
          roleOnStudy,
          env,
        )
      : sendContributorInvitationEmail(
          invitationEmail,
          study.name,
          study.id,
          organization.name,
          `${creator.firstName} ${creator.lastName}`,
          existingAccount.user.firstName,
          env,
        )
  }

  const token = await updateUserResetToken(invitationEmail, DAY)

  return roleOnStudy
    ? sendNewUserOnStudyInvitationEmail(
        invitationEmail,
        token,
        study.name,
        study.id,
        organization.name,
        `${creator.firstName} ${creator.lastName}`,
        roleOnStudy,
        env,
      )
    : sendNewContributorInvitationEmail(
        invitationEmail,
        token,
        study.name,
        study.id,
        organization.name,
        `${creator.firstName} ${creator.lastName}`,
        env,
      )
}
