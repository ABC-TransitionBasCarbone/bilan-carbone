import { getDeactivableFeatureRestrictions } from '@/services/serverFunctions/deactivableFeatures'
import { addUserChecklistItem, sendEmailToAddedUser } from '@/services/serverFunctions/user'
import { AuthorizedInOrgaUserStatus } from '@/services/users'
import { getRoleToSetForUntrained } from '@/utils/user'
import { userSessionToDbUser } from '@/utils/userAccounts'
import { Prisma } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import type { Level } from '@abc-transitionbascarbone/common/db/enums'
import {
  DeactivatableFeature,
  Environment,
  Role,
  UserChecklist,
  UserStatus,
} from '@abc-transitionbascarbone/common/db/enums'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { AddMemberCommand } from '@abc-transitionbascarbone/common/services/serverFunctions/user.command'
import { signPassword } from '@abc-transitionbascarbone/common/utils/auth'
import { environmentsWithChecklist } from '@abc-transitionbascarbone/common/utils/environments'
import { UserSession } from 'next-auth'
import { addAccount, getAccountByEmailAndEnvironment, getAccountByEmailAndOrganizationVersionId } from './account'

export const getUserByEmailWithSensibleInformations = (email: string) =>
  prismaClient.user.findUnique({
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      level: true,
      password: true,
      resetToken: true,
      accounts: true,
    },
    where: { email },
  })

export const getUserSourceById = (id: string) =>
  prismaClient.user.findUnique({ where: { id }, select: { source: true } })

export const getUserById = (id: string) =>
  prismaClient.user.findUnique({ where: { id }, select: { firstName: true, lastName: true, email: true, level: true } })

export const getUserWithAccountsAndOrganizationsById = async (id: string) => {
  const user = await prismaClient.user.findUnique({
    where: { id },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      accounts: {
        select: {
          id: true,
          environment: true,
          status: true,
          organizationVersion: {
            select: {
              id: true,
              environment: true,
              activatedLicence: true,
              organization: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  })

  if (!user) {
    throw new Error(`User with id ${id} not found`)
  }

  const userWithOnlyActiveAccounts = {
    ...user,
    accounts: user.accounts.filter((a) => a.status === UserStatus.ACTIVE),
  }

  return userWithOnlyActiveAccounts
}

export const getAccountByIdWithAllowedStudies = (id: string) =>
  prismaClient.account.findUnique({ where: { id }, include: { allowedStudies: true, contributors: true } })

export type UserWithAllowedStudies = AsyncReturnType<typeof getAccountByIdWithAllowedStudies>

const getFirstActivationRole = async (
  transaction: Prisma.TransactionClient,
  account: { status: UserStatus; role: Role; organizationVersionId: string | null },
  level: Level | null,
  env: Environment,
) => {
  const isBCOrTiltAccount = env === Environment.BC || env === Environment.TILT
  const isValidatedDefaultAccount = account.status === UserStatus.VALIDATED && account.role === Role.DEFAULT
  const organizationVersionId = account.organizationVersionId

  if (isBCOrTiltAccount && isValidatedDefaultAccount && organizationVersionId) {
    // Seuls les comptes actifs de cette organisation comptent pour la validation du premier membre.
    const hasActiveAccountInOrganizationVersion =
      (await transaction.account.count({
        where: { organizationVersionId, status: UserStatus.ACTIVE },
      })) > 0

    if (!hasActiveAccountInOrganizationVersion) {
      return level ? Role.ADMIN : Role.GESTIONNAIRE
    }
  }
}

const createActivationChecklistSteps = async (transaction: Prisma.TransactionClient, userId: string) => {
  const accounts = await transaction.account.findMany({
    where: { userId, status: { in: AuthorizedInOrgaUserStatus } },
  })

  await Promise.all(
    accounts
      .filter((account) => environmentsWithChecklist.includes(account.environment))
      .map((account) =>
        transaction.userCheckedStep.upsert({
          where: { accountId_step: { accountId: account.id, step: UserChecklist.CreateAccount } },
          update: {},
          create: { accountId: account.id, step: UserChecklist.CreateAccount },
        }),
      ),
  )
}

type ActivationAccount = {
  id: string
  environment: Environment
  status: UserStatus
  role: Role
  organizationVersionId: string | null
}

const finalizeAccountActivation = async (
  transaction: Prisma.TransactionClient,
  userId: string,
  account: ActivationAccount,
  level: Level | null,
  accountWhere: Prisma.AccountWhereUniqueInput,
) => {
  const firstActivationRole = await getFirstActivationRole(transaction, account, level, account.environment)

  await Promise.all([
    createActivationChecklistSteps(transaction, userId),
    transaction.account.update({
      where: accountWhere,
      data: {
        activationRequestedAt: null,
        status: UserStatus.ACTIVE,
        ...(firstActivationRole && { role: firstActivationRole }),
      },
    }),
  ])
}

const updatePassword = async (
  transaction: Prisma.TransactionClient,
  email: string,
  env: Environment,
  signedPassword: string,
) => {
  const user = await transaction.user.findUnique({ where: { email } })
  if (!user) {
    throw new Error(`User with email ${email} not found`)
  }

  const account = await transaction.account.findFirst({
    where: {
      userId: user.id,
      environment: env,
      status: { in: AuthorizedInOrgaUserStatus },
    },
  })
  if (!account) {
    throw new Error(`Account with email ${email} for environment ${env} not found or has a wrong status`)
  }

  const updatedUser = await transaction.user.update({
    where: { email },
    data: { resetToken: null, password: signedPassword },
  })
  await finalizeAccountActivation(transaction, user.id, account, user.level, {
    userId_environment: { userId: user.id, environment: env },
  })

  return updatedUser
}

export const isStudyInvitationActivationTokenValid = async (email: string, accountId: string, tokenHash: string) =>
  Boolean(
    await prismaClient.user.findFirst({
      where: {
        email,
        resetToken: tokenHash,
        accounts: { some: { id: accountId, status: UserStatus.VALIDATED } },
      },
      select: { id: true },
    }),
  )

export const activateStudyInvitationAccount = async (email: string, accountId: string, tokenHash: string) =>
  prismaClient.$transaction(
    async (transaction) => {
      const user = await transaction.user.findUnique({
        where: { email },
        select: { id: true, level: true },
      })

      if (!user) {
        console.error('activateStudyInvitationAccount: invitation token mismatch', {
          accountId,
          email,
        })
        throw new Error(NOT_AUTHORIZED)
      }

      const account = await transaction.account.findFirst({
        where: { id: accountId, userId: user.id },
        select: {
          id: true,
          organizationVersionId: true,
          role: true,
          status: true,
          environment: true,
        },
      })

      if (!account) {
        console.error('activateStudyInvitationAccount: invitation token mismatch', {
          accountId,
          userId: user.id,
        })
        throw new Error(NOT_AUTHORIZED)
      }

      if (account.status !== UserStatus.VALIDATED) {
        console.error('activateStudyInvitationAccount: account is not awaiting invitation activation', {
          accountId,
          userId: user.id,
        })
        throw new Error(NOT_AUTHORIZED)
      }

      const consumedToken = await transaction.user.updateMany({
        where: { id: user.id, resetToken: tokenHash },
        data: { resetToken: null },
      })
      if (consumedToken.count !== 1) {
        console.error('activateStudyInvitationAccount: invitation token mismatch', {
          accountId,
          userId: user.id,
        })
        throw new Error(NOT_AUTHORIZED)
      }

      await finalizeAccountActivation(transaction, user.id, account, user.level, { id: account.id })
    },
    { isolationLevel: 'Serializable' },
  )

export const updateUserPasswordForEmail = async (
  email: string,
  password: string,
  env: Environment,
  transaction?: Prisma.TransactionClient,
) => {
  const signedPassword = await signPassword(password)

  return transaction
    ? updatePassword(transaction, email, env, signedPassword)
    : prismaClient.$transaction((transaction) => updatePassword(transaction, email, env, signedPassword), {
        isolationLevel: 'Serializable',
      })
}

export const deleteUserFromOrga = async (email: string, organizationVersionId: string | null) => {
  const account = await getAccountByEmailAndOrganizationVersionId(email, organizationVersionId)
  if (!account) {
    return null
  }

  await prismaClient.account.update({
    where: { id: account.id },
    data: { organizationVersionId: null, status: UserStatus.IMPORTED },
  })
}

export const validateUser = (accountId: string, transaction: Prisma.TransactionClient = prismaClient) =>
  transaction.account.update({
    where: { id: accountId },
    data: { status: UserStatus.VALIDATED },
  })

export const hasAccountToValidateInOrganization = async (organizationVersionId: string | null) =>
  organizationVersionId
    ? prismaClient.account.count({
        where: { organizationVersionId, status: UserStatus.PENDING_REQUEST },
      })
    : 0

export const organizationVersionActiveAccountsCount = async (organizationVersionId: string) =>
  prismaClient.account.count({ where: { organizationVersionId, status: UserStatus.ACTIVE } })

export const getUserApplicationSettings = (accountId: string) =>
  prismaClient.userApplicationSettings.upsert({ where: { accountId }, update: {}, create: { accountId } })

export const getUsers = () => prismaClient.user.findMany({ select: { id: true, email: true } })

export const getUsersCheckedSteps = async (accountId: string) =>
  prismaClient.userCheckedStep.findMany({ where: { accountId } })

export const finalizeUserChecklist = async (accountId: string) =>
  prismaClient.userCheckedStep.create({
    data: { accountId, step: UserChecklist.Completed },
  })

export const createOrUpdateUserCheckedStep = async (accountId: string, step: UserChecklist) =>
  prismaClient.userCheckedStep.upsert({
    where: { accountId_step: { accountId, step } },
    update: {},
    create: { accountId, step },
  })

export const getUserFormationFormStart = async (userId: string) =>
  (await prismaClient.user.findUnique({ where: { id: userId }, select: { formationFormStartTime: true } }))
    ?.formationFormStartTime

export const startUserFormationForm = async (userId: string, date: Date) =>
  prismaClient.user.update({ where: { id: userId }, data: { formationFormStartTime: date } })

export const updateUserApplicationSettings = (accountId: string, data: Prisma.UserApplicationSettingsUpdateInput) =>
  prismaClient.userApplicationSettings.update({
    where: { accountId },
    data,
  })

export const getUserByIdWithAccounts = (id: string) =>
  prismaClient.user.findUnique({ where: { id }, include: { accounts: true } })

export type UserWithAccounts = AsyncReturnType<typeof getUserByIdWithAccounts>

export const getUserByEmail = (email: string) =>
  prismaClient.user.findUnique({ where: { email }, include: { accounts: { include: { organizationVersion: true } } } })

export const updateUser = (userId: string, data: Partial<Prisma.UserCreateInput>) =>
  prismaClient.user.update({
    where: { id: userId },
    data,
  })

export const createUsersWithAccount = async (
  users: (Prisma.UserCreateManyInput & { account: Prisma.AccountCreateInput })[],
  transaction: Prisma.TransactionClient = prismaClient,
) => {
  const deactivatedFeaturesRestrictions = await getDeactivableFeatureRestrictions(DeactivatableFeature.Creation)
  let filteredUsers = users

  if (deactivatedFeaturesRestrictions?.active) {
    const notAllowedEnvironments = users.some(({ account }) =>
      deactivatedFeaturesRestrictions.deactivatedEnvironments.includes(account.environment),
    )
    filteredUsers = users.filter(
      ({ account }) => !deactivatedFeaturesRestrictions.deactivatedEnvironments.includes(account.environment),
    )
    if (notAllowedEnvironments) {
      console.log(
        'Creation of users from these environments is not allowed: ',
        deactivatedFeaturesRestrictions.deactivatedEnvironments,
      )
    }
  }

  const newUsers = await transaction.user.createMany({
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    data: filteredUsers.map(({ account, ...user }) => user),
    skipDuplicates: true,
  })

  const emails = filteredUsers.map(({ email }) => email)

  const createdUsers = await transaction.user.findMany({
    where: { email: { in: emails } },
  })

  let newAccountCount = 0
  for (const user of createdUsers) {
    const originalUsers = filteredUsers.filter((u) => u.email === user.email)
    if (!originalUsers.length) {
      throw new Error(`No account info for user ${user.email}`)
    }

    for (const originalUser of originalUsers) {
      const accountAlreadyExists = await getAccountByEmailAndEnvironment(
        user.email,
        originalUser.account.environment,
        transaction,
      )
      if (accountAlreadyExists) {
        continue
      }
      await transaction.account.create({
        data: {
          ...originalUser.account,
          user: {
            connect: { id: user.id },
          },
        },
      })
      newAccountCount++
    }
  }
  console.log('New account count:', newAccountCount)

  return { newUsers, newAccounts: { count: newAccountCount } }
}

export const updateAccount = (
  accountId: string,
  data: Partial<Prisma.AccountUpdateInput & { role: Exclude<Role, 'SUPER_ADMIN'> | undefined }>,
  userData?: Partial<Prisma.UserUpdateInput>,
  transaction: Prisma.TransactionClient = prismaClient,
) =>
  transaction.account.update({
    where: { id: accountId },
    data: {
      ...data,
      user: { update: { ...userData } },
    },
  })

export const resetUserFeedbackDate = async () => prismaClient.account.updateMany({ data: { feedbackDate: null } })

export const getUserFeedbackDate = async (accountId: string) =>
  prismaClient.account.findUnique({ select: { feedbackDate: true }, where: { id: accountId } })

export const updateUserFeedbackDate = async (accountId: string, feedbackDate: Date) =>
  prismaClient.account.update({ where: { id: accountId }, data: { feedbackDate } })

export const addUser = async (
  newMember: Omit<Prisma.UserCreateInput, 'accounts'> & {
    accounts: { create: Omit<Prisma.AccountCreateInput, 'user'> }
    role?: Exclude<Role, 'SUPER_ADMIN'>
  },
) => {
  const deactivatedFeaturesRestrictions = await getDeactivableFeatureRestrictions(DeactivatableFeature.Creation)
  if (deactivatedFeaturesRestrictions?.active) {
    const createAccount = newMember.accounts.create

    const notAllowedEnvironments =
      createAccount.environment === undefined ||
      deactivatedFeaturesRestrictions.deactivatedEnvironments.includes(createAccount.environment)

    if (notAllowedEnvironments) {
      throw new Error(NOT_AUTHORIZED)
    }
  }
  return prismaClient.user.create({
    data: newMember,
    select: {
      id: true,
      accounts: {
        select: {
          id: true,
          environment: true,
        },
      },
    },
  })
}

export const handleAddingUser = async (creator: UserSession, newUser: AddMemberCommand) => {
  const environment = creator.environment
  const memberExists = await getUserByEmail(newUser.email.toLowerCase())

  const isMemberActiveInSomeEnv = memberExists?.accounts.some((a) => a.status === UserStatus.ACTIVE)
  const memberAccountForEnv = memberExists?.accounts.find((a) => a.environment === environment)
  const isAccountSuspended = memberAccountForEnv?.status === UserStatus.SUSPENDED

  if (memberAccountForEnv?.role === Role.SUPER_ADMIN || newUser.role === Role.SUPER_ADMIN || isAccountSuspended) {
    throw new Error(NOT_AUTHORIZED)
  }

  const userFromDb = await getUserByEmail(creator.email)
  if (!userFromDb || !creator.organizationVersionId) {
    throw new Error(NOT_AUTHORIZED)
  }

  if (!memberExists) {
    const newMember = {
      firstName: newUser.firstName,
      lastName: newUser.lastName,
      email: newUser.email.toLowerCase(),
      level: null,
      source: userFromDb.source,
      accounts: {
        create: {
          role: getRoleToSetForUntrained(newUser.role, environment),
          status: UserStatus.VALIDATED,
          organizationVersionId: creator.organizationVersionId,
          environment: environment,
        },
      },
    }

    await addUser(newMember)

    await addUserChecklistItem(UserChecklist.AddCollaborator)
  } else if (!memberAccountForEnv) {
    await addAccount({
      status: isMemberActiveInSomeEnv ? UserStatus.ACTIVE : UserStatus.VALIDATED,
      role: memberExists.level ? newUser.role : getRoleToSetForUntrained(newUser.role, environment),
      environment,
      user: { connect: { id: memberExists.id } },
      organizationVersion: { connect: { id: creator.organizationVersionId } },
    })
  } else {
    if (memberAccountForEnv.status === UserStatus.ACTIVE && memberAccountForEnv.organizationVersionId) {
      throw new Error(NOT_AUTHORIZED)
    }

    const updateMember = {
      firstName: newUser.firstName,
      lastName: newUser.lastName,
    }

    const updateMemberAccount = {
      status: isMemberActiveInSomeEnv ? UserStatus.ACTIVE : UserStatus.VALIDATED,
      role: memberExists.level
        ? memberAccountForEnv.role
        : getRoleToSetForUntrained(memberAccountForEnv.role, creator.environment),
      organizationVersion: { connect: { id: creator.organizationVersionId } },
    }
    await updateAccount(memberAccountForEnv.id, updateMemberAccount, updateMember)
  }

  await sendEmailToAddedUser(
    newUser.email.toLowerCase(),
    userSessionToDbUser(creator),
    newUser.firstName,
    creator.environment,
    creator.organizationVersionId,
  )
}
