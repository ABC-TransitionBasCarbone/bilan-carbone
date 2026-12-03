import { getDeactivableFeatureRestrictions } from '@/services/serverFunctions/deactivableFeatures'
import { findUserInfo } from '@/utils/user'
import type { Prisma } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { DeactivatableFeature, Environment, Role, UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { isCourseEnvironment } from '@abc-transitionbascarbone/common/utils/environments'
import { UserSession } from 'next-auth'
import { AccountWithUserSelect } from './account.select'
import { OrganizationVersionWithOrganizationSelect } from './organization.select'

export const getAccountByEmailAndOrganizationVersionId = (email: string, organizationVersionId: string | null) => {
  return prismaClient.account.findFirst({
    where: { user: { email }, organizationVersionId },
    select: AccountWithUserSelect,
  })
}

export const getAccountById = (id: string) =>
  prismaClient.account.findUnique({
    where: { id },
    select: AccountWithUserSelect,
  })

export const changeAccountRole = (id: string, role: Role) =>
  prismaClient.account.update({
    data: { role },
    where: { id },
  })

export const getAccountOrganizationVersions = async (accountId: string) => {
  if (!accountId) {
    return []
  }

  const account = await prismaClient.account.findUnique({
    select: {
      role: true,
      organizationVersion: { select: OrganizationVersionWithOrganizationSelect },
    },
    where: { id: accountId },
  })

  if (!account || !account.organizationVersion) {
    return []
  }

  const isCR = account.organizationVersion.isCR
  const isProfessorInCourseEnv =
    isCourseEnvironment(account.organizationVersion.environment) &&
    account.organizationVersion.professorCourseSessions.length > 0
  if (isCR || isProfessorInCourseEnv) {
    const childOrganizations = await prismaClient.organizationVersion.findMany({
      ...{ select: OrganizationVersionWithOrganizationSelect },
      where: { parentId: account.organizationVersion.id },
    })
    return [account.organizationVersion, ...childOrganizations]
  }

  return [account.organizationVersion]
}

export const getAccountByEmailAndEnvironment = (
  email: string,
  environment: Environment,
  transaction: Prisma.TransactionClient = prismaClient,
) => {
  return transaction.account.findFirst({
    where: { user: { email }, environment },
    select: AccountWithUserSelect,
  })
}

export type OrganizationWithSites = AsyncReturnType<typeof getAccountOrganizationVersions>[0]

export const getAccountFromUserOrganization = (
  user: Pick<UserSession, 'role' | 'organizationVersionId' | 'environment'>,
) => prismaClient.account.findMany({ ...findUserInfo(user), orderBy: { user: { email: 'asc' } } })
export type TeamMember = AsyncReturnType<typeof getAccountFromUserOrganization>[number]

export const getAccountsFromOrganization = (
  organizationVersionId: string,
  transaction: Prisma.TransactionClient = prismaClient,
) =>
  transaction.account.findMany({
    select: { user: { select: { email: true, firstName: true, lastName: true } }, status: true, role: true },
    where: { organizationVersionId },
    orderBy: { user: { email: 'asc' } },
  })

export const getAccountsFromOrganizationForActivation = (
  organizationVersionId: string,
  excludeAccountId: string,
  transaction: Prisma.TransactionClient = prismaClient,
) =>
  transaction.account.findMany({
    select: {
      activationRequestedAt: true,
      id: true,
      role: true,
      status: true,
      user: { select: { email: true, firstName: true, lastName: true } },
      organizationVersionId: true,
    },
    where: {
      activationRequestedAt: { not: null },
      organizationVersionId,
      status: { not: UserStatus.ACTIVE },
      id: { not: excludeAccountId },
    },
    orderBy: { activationRequestedAt: 'desc' },
  })

export const removeOtherAccountActivation = async (
  currentAccount: { id: string; organizationVersionId: string },
  reservedAccount: { id: string },
  transaction: Prisma.TransactionClient,
) => {
  const activeAccountsCount = await transaction.account.count({
    where: { organizationVersionId: currentAccount.organizationVersionId, status: UserStatus.ACTIVE },
  })

  if (activeAccountsCount > 0) {
    return false
  }

  await transaction.account.update({
    where: { id: reservedAccount.id },
    data: {
      feedbackDate: null,
      formationEndDate: null,
      formationName: null,
      formationStartDate: null,
      importedFileDate: null,
      activationRequestedAt: null,
      organizationVersion: { disconnect: true },
      role: Role.DEFAULT,
      status: UserStatus.IMPORTED,
    },
  })

  const account = await transaction.account.findUnique({
    where: { id: reservedAccount.id },
  })

  if (!account) {
    throw new Error('Account not found')
  }

  await transaction.user.update({
    where: { id: account.userId },
    data: {
      resetToken: null,
    },
  })

  return true
}

export const addAccount = async (account: Prisma.AccountCreateInput & { role: Exclude<Role, 'SUPER_ADMIN'> }) => {
  const deactivatedFeaturesRestrictions = await getDeactivableFeatureRestrictions(DeactivatableFeature.Creation)
  if (
    deactivatedFeaturesRestrictions?.active &&
    deactivatedFeaturesRestrictions.deactivatedEnvironments.includes(account.environment)
  ) {
    throw new Error(NOT_AUTHORIZED)
  }

  return prismaClient.account.create({
    data: account,
    select: AccountWithUserSelect,
  })
}
export const getAccountsUserLevel = (ids: string[]) =>
  prismaClient.account.findMany({
    where: { id: { in: ids } },
    select: { id: true, user: { select: { level: true } } },
  })

export const getAccountsFromUser = (user: UserSession) =>
  prismaClient.account.findMany({ where: { userId: user.userId } })

export const getAccountsByUserIdsAndEnvironment = (userIds: string[], environment: Environment) =>
  prismaClient.account.findMany({
    where: { userId: { in: userIds }, environment },
    select: {
      id: true,
      user: { select: { id: true } },
    },
  })
