import 'server-only'

import { getOrganizationVersionForRightsCheck } from '@/db/organization'
import { getUserById } from '@/db/user'
import { hasActiveLicence } from '@/utils/organization'
import { Role } from '@abc-transitionbascarbone/common/db/enums'
import { isCourseEnvironment } from '@abc-transitionbascarbone/common/utils/environments'
import { UserSession } from 'next-auth'
import { canCreateAStudy } from './study'

export const canCreateEmissionFactor = async (
  account: Pick<UserSession, 'role' | 'userId' | 'organizationVersionId' | 'environment' | 'accountId'>,
) => {
  const hasRole = ([Role.ADMIN, Role.COLLABORATOR, Role.SUPER_ADMIN] as Role[]).includes(account.role)

  const user = await getUserById(account.userId)
  if (!user) {
    return false
  }

  if (isCourseEnvironment(account.environment)) {
    return canCreateAStudy({
      ...user,
      accountId: account.accountId,
      environment: account.environment,
      organizationVersionId: account.organizationVersionId,
      role: account.role,
    })
  }

  const hasLevel = !!user.level
  const organizationVersion = await getOrganizationVersionForRightsCheck(account.organizationVersionId)

  return organizationVersion && hasActiveLicence(organizationVersion) && hasRole && hasLevel
}
