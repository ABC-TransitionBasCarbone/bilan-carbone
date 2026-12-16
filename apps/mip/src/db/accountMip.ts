import { canEditMemberRole } from '@/utils/user'
import { Prisma } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { findAccountMipSelect } from '@abc-transitionbascarbone/common/db/db/common.select'
import { Environment, RoleMip, UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import { UserSession } from 'next-auth'
import { AccountMipWithUserSelect } from './accountMip.select'

export const getAccountMipByEmailAndOrganizationVersionMipId = (
  email: string,
  organizationVersionMipId: string | null,
) => {
  return prismaClient.accountMip.findFirst({
    where: { user: { email }, organizationVersionMipId },
    select: AccountMipWithUserSelect,
  })
}

export const getAccountMipById = (id: string) =>
  prismaClient.accountMip.findUnique({
    where: { id },
    select: AccountMipWithUserSelect,
  })

export const getAccountMipFromUserOrganization = (user: UserSession) =>
  prismaClient.accountMip.findMany({
    select: findAccountMipSelect(),
    where: canEditMemberRole(user)
      ? { organizationVersionMipId: user.organizationVersionMipId }
      : { status: UserStatus.ACTIVE, organizationVersionMipId: user.organizationVersionMipId },
    orderBy: { user: { email: 'asc' } },
  })
export type TeamMember = AsyncReturnType<typeof getAccountMipFromUserOrganization>[number]

export const changeAccountMipRole = (id: string, role: RoleMip) =>
  prismaClient.accountMip.update({
    data: { role },
    where: { id },
  })

export const updateAccountMip = (
  accountMipId: string,
  data: Partial<Prisma.AccountMipUpdateInput & { role: Exclude<RoleMip, 'SUPER_ADMIN'> | undefined }>,
  userData?: Partial<Prisma.UserUpdateInput>,
) =>
  prismaClient.accountMip.update({
    where: { id: accountMipId },
    data: {
      ...data,
      user: { update: { ...userData } },
    },
  })

export const addAccountMip = async (
  accountMip: Prisma.AccountMipCreateInput & { role: Exclude<RoleMip, 'SUPER_ADMIN'> },
) => {
  return prismaClient.accountMip.create({
    data: accountMip,
    select: AccountMipWithUserSelect,
  })
}

export const getAccountMipByEmailAndEnvironment = (email: string, environment: Environment) => {
  return prismaClient.accountMip.findFirst({
    where: { user: { email }, environment },
    select: AccountMipWithUserSelect,
  })
}
