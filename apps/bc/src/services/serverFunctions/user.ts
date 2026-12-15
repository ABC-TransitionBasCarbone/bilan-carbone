'use server'

import {
  addAccount,
  changeAccountRole,
  getAccountByEmailAndEnvironment,
  getAccountByEmailAndOrganizationVersionId,
  getAccountById,
  getAccountFromUserOrganization,
  getAccountsFromOrganization,
  getAccountsFromOrganizationForActivation,
  getAccountsFromUser,
  removeOtherAccountActivation,
} from '@/db/account'
import { findCncByCncCode } from '@/db/cnc'
import { isFeatureActiveForEnvironment } from '@/db/deactivableFeatures'
import {
  createOrganizationWithVersion,
  fillOrganizationAssociationIdentifiers,
  getOrganizationVersionByOrganizationIdAndEnvironment,
  getOrganizationVersionForRightsCheck,
  getOrgNameByOrgVersionId,
  getRawOrganizationBySiret,
  getRawOrganizationBySiteCNC,
  getRawOrganizationBySiteEstablishmentId,
  getRawOrganizationByWordpressId,
  getRawOrganizationsBySiret,
  isOrganizationVersionCR,
} from '@/db/organization'
import { addSite } from '@/db/site'
import { MinimalStudyForRights } from '@/db/study'
import {
  addUser,
  createOrUpdateUserCheckedStep,
  deleteUserFromOrga,
  finalizeUserChecklist,
  getUserApplicationSettings,
  getUserByEmail,
  getUserFeedbackDate,
  getUserFormationFormStart,
  getUsers,
  getUsersCheckedSteps,
  getUserSourceById,
  handleAddingUser,
  organizationVersionActiveAccountsCount,
  startUserFormationForm,
  updateAccount,
  updateUser,
  updateUserApplicationSettings,
  updateUserFeedbackDate,
  updateUserPasswordForEmail,
  UserWithAccounts,
  validateUser,
} from '@/db/user'
import { processUsers } from '@/scripts/ftp/userImport'
import { AccountWithUser } from '@/types/account.types'
import { withServerResponse } from '@/utils/serverResponse'
import { getRoleToSetForUntrained } from '@/utils/user'
import { accountWithUserToUserSession, hasOrganizationVersion, userSessionToDbUser } from '@/utils/userAccounts'
import { Organization, Prisma } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { updateUserResetTokenForEmail } from '@abc-transitionbascarbone/common/db/db'
import {
  Country,
  DeactivatableFeature,
  Environment,
  Level,
  Role,
  UserChecklist,
  UserStatus,
} from '@abc-transitionbascarbone/common/db/enums'
import {
  sendAccountActivatedEmail,
  sendActivationEmail,
  sendActivationRequest,
  sendAddedActiveUserEmail,
  sendAddedUsersByFile,
  sendContributorInvitationEmail,
  sendNewContributorInvitationEmail,
  sendNewUserEmail,
  sendNewUserOnStudyInvitationEmail,
  sendResetPassword,
  sendUserOnStudyInvitationEmail,
} from '@abc-transitionbascarbone/common/services/email/email'
import { EMAIL_SENT, MORE_THAN_ONE, NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { updateUserResetToken } from '@abc-transitionbascarbone/common/services/serverFunctions/user'
import { AddMemberCommand } from '@abc-transitionbascarbone/common/services/serverFunctions/user.command'
import { DAY, HOUR, MIN, TIME_IN_MS, YEAR } from '@abc-transitionbascarbone/common/utils'
import { computePasswordValidation } from '@abc-transitionbascarbone/common/utils/auth'
import { environmentsWithChecklist, isCourseEnvironment } from '@abc-transitionbascarbone/common/utils/environments'
import { generateResetToken, hashResetToken } from '@abc-transitionbascarbone/common/utils/userTokens'
import jwt from 'jsonwebtoken'
import { UserSession } from 'next-auth'
import { getAssociationByIdentifier, getCompanyName } from '../associationApi'
import { auth, dbActualizedAuth } from '../auth'
import { getUserCheckList } from '../checklist'
import {
  ASSOCIATION_ESTABLISHMENT_REQUIRED,
  ASSOCIATION_IDENTIFIERS_MISMATCH,
  ASSOCIATION_NO_ESTABLISHMENT,
  NOT_ASSOCIATION_SIRET,
  ORGANIZATION_ACTIVATION_IN_PROGRESS,
  REQUEST_SENT,
  UNKNOWN_SCHOOL,
  UNKNOWN_SIRET_OR_CNC,
} from '../permissions/check'
import { isBC, isTilt } from '../permissions/environment'
import { canAddMember, canChangeRole, canDeleteMember, canEditSelfRole } from '../permissions/user'
import { establishmentTypeMap, School } from '../schoolApi'
import { getDeactivableFeatureRestrictions } from './deactivableFeatures'
import { EditProfileCommand, EditSettingsCommand } from './user.command'

export const sendEmailToAddedUser = async (
  email: string,
  user: Pick<UserSession, 'firstName' | 'lastName'>,
  newUserName: string,
  env: Environment,
  orgaVersionId: string,
) =>
  withServerResponse('sendEmailToAddedUser', async () => {
    const addedMember = await getUserByEmail(email)
    const activeAccounts = addedMember?.accounts.filter((account) => account.status === UserStatus.ACTIVE)
    const name = await getOrgNameByOrgVersionId(orgaVersionId)

    if (activeAccounts?.length && activeAccounts.length > 0) {
      return sendAddedActiveUserEmail(
        email,
        `${user.firstName} ${user.lastName}`,
        newUserName,
        env,
        activeAccounts.map((account) => account.environment),
        name || '',
      )
    }

    const token = await updateUserResetToken(email, 1 * DAY)
    return sendNewUserEmail(email, token, `${user.firstName} ${user.lastName}`, newUserName, env)
  })

const ACTIVATION_RESERVATION_WINDOW_IN_MS = DAY * TIME_IN_MS

const getOrganizationActivationReservation = async (
  organizationVersionId: string,
  currentAccountId: string,
  transaction: Prisma.TransactionClient,
) => {
  const accounts = await getAccountsFromOrganizationForActivation(organizationVersionId, currentAccountId, transaction)

  return accounts.length > 0 ? accounts[0] : null
}

const checkIfOtherAccountHasReservationActivation = async (
  accountId: string,
  accountOrganizationVersionId: string,
  transaction: Prisma.TransactionClient,
) => {
  const activationReservation = await getOrganizationActivationReservation(
    accountOrganizationVersionId,
    accountId,
    transaction,
  )

  if (!activationReservation || !activationReservation.activationRequestedAt) {
    return
  }

  const activationExpiresAt =
    new Date(activationReservation.activationRequestedAt).getTime() + ACTIVATION_RESERVATION_WINDOW_IN_MS

  if (activationExpiresAt > Date.now()) {
    throw new Error(ORGANIZATION_ACTIVATION_IN_PROGRESS)
  }

  const removeSucceeded = await removeOtherAccountActivation(
    { id: accountId, organizationVersionId: accountOrganizationVersionId },
    activationReservation,
    transaction,
  )

  if (!removeSucceeded) {
    throw new Error(ORGANIZATION_ACTIVATION_IN_PROGRESS)
  }

  return
}

export const sendInvitation = async (
  email: string,
  study: MinimalStudyForRights,
  organization: Organization,
  creator: UserSession,
  roleOnStudy: string,
  env: Environment,
  existingAccount?: AccountWithUser,
) =>
  withServerResponse('sendInvitation', async () => {
    if (existingAccount && existingAccount.status === UserStatus.ACTIVE) {
      return roleOnStudy
        ? sendUserOnStudyInvitationEmail(
            email,
            study.name,
            study.id,
            organization.name,
            `${creator.firstName} ${creator.lastName}`,
            existingAccount.user.firstName,
            roleOnStudy,
            env,
          )
        : sendContributorInvitationEmail(
            email,
            study.name,
            study.id,
            organization.name,
            `${creator.firstName} ${creator.lastName}`,
            existingAccount.user.firstName,
            env,
          )
    }

    const token = await updateUserResetToken(email, 1 * DAY)

    return roleOnStudy
      ? sendNewUserOnStudyInvitationEmail(
          email,
          token,
          study.name,
          study.id,
          organization.name,
          `${creator.firstName} ${creator.lastName}`,
          roleOnStudy,
          env,
        )
      : sendNewContributorInvitationEmail(
          email,
          token,
          study.name,
          study.id,
          organization.name,
          `${creator.firstName} ${creator.lastName}`,
          env,
        )
  })

const sendActivation = async (email: string, fromReset: boolean, env: Environment) => {
  const token = await updateUserResetToken(email, 1 * DAY)
  return sendActivationEmail(email, token, fromReset, env)
}

export const addMember = async (member: AddMemberCommand) =>
  withServerResponse('addMember', async () => {
    const session = await dbActualizedAuth()
    if (!session || !session.user || !session.user.organizationVersionId || member.role === Role.SUPER_ADMIN) {
      throw new Error(NOT_AUTHORIZED)
    }

    if (!canAddMember(session.user, member, session.user.organizationVersionId)) {
      throw new Error(NOT_AUTHORIZED)
    }

    await handleAddingUser(session.user, member)
  })

export const validateMember = async (email: string, role: Role) =>
  withServerResponse('validateMember', async () => {
    const session = await dbActualizedAuth()
    if (!session || !session.user || !session.user.organizationVersionId) {
      throw new Error(NOT_AUTHORIZED)
    }

    const member = await getAccountByEmailAndOrganizationVersionId(email, session.user.organizationVersionId)
    if (
      !member ||
      !canAddMember(session.user, member, member.organizationVersionId) ||
      member.status === UserStatus.SUSPENDED
    ) {
      throw new Error(NOT_AUTHORIZED)
    }

    const changeRoleResult = await changeRole(email, role)
    if (!changeRoleResult.success) {
      throw new Error(changeRoleResult.errorMessage)
    }

    await validateUser(member.id)

    await sendEmailToAddedUser(
      member.user.email.toLowerCase(),
      userSessionToDbUser(session.user),
      member.user.firstName,
      session.user.environment,
      session.user.organizationVersionId,
    )
  })

export const resendInvitation = async (email: string) =>
  withServerResponse('resendInvitation', async () => {
    const session = await dbActualizedAuth()
    if (!session || !session.user || !session.user.organizationVersionId) {
      throw new Error(NOT_AUTHORIZED)
    }

    const member = await getAccountByEmailAndOrganizationVersionId(email, session.user.organizationVersionId)
    if (!member || !canAddMember(session.user, member, member.organizationVersionId)) {
      throw new Error(NOT_AUTHORIZED)
    }

    await sendEmailToAddedUser(
      member.user.email,
      userSessionToDbUser(session.user),
      member.user.firstName,
      session.user.environment,
      session.user.organizationVersionId,
    )
  })

export const deleteMember = async (email: string) =>
  withServerResponse('deleteMember', async () => {
    const session = await dbActualizedAuth()
    if (!session || !session.user) {
      throw new Error(NOT_AUTHORIZED)
    }

    const accountToRemove = await getAccountByEmailAndOrganizationVersionId(email, session.user.organizationVersionId)
    if (!canDeleteMember(session.user, accountToRemove as AccountWithUser)) {
      throw new Error(NOT_AUTHORIZED)
    }
    await deleteUserFromOrga(email, session.user.organizationVersionId)
  })

export const changeRole = async (email: string, role: Role) =>
  withServerResponse('changeRole', async () => {
    const session = await dbActualizedAuth()
    if (!session || !session.user || !session.user.organizationVersionId) {
      throw new Error(NOT_AUTHORIZED)
    }

    const accountToChange = await getAccountByEmailAndOrganizationVersionId(email, session.user.organizationVersionId)

    if (!accountToChange) {
      throw new Error(NOT_AUTHORIZED)
    }

    if (!canChangeRole(session.user, accountToChange as AccountWithUser, role)) {
      throw new Error(NOT_AUTHORIZED)
    }

    const team = await getAccountFromUserOrganization(session.user)
    const selfEditRolesCount = team.filter((member) => canEditSelfRole(member.role)).length
    if (
      accountToChange &&
      selfEditRolesCount === 1 &&
      canEditSelfRole(accountToChange.role) &&
      !canEditSelfRole(role)
    ) {
      return MORE_THAN_ONE
    }

    const targetAccount = await getAccountById(accountToChange.id)
    if (!targetAccount || targetAccount.organizationVersionId !== session.user.organizationVersionId) {
      throw new Error(NOT_AUTHORIZED)
    }

    await changeAccountRole(accountToChange.id, role)
  })

export const updateUserProfile = async (command: EditProfileCommand) =>
  withServerResponse('updateUserProfile', async () => {
    const session = await auth()
    if (!session || !session.user) {
      throw new Error(NOT_AUTHORIZED)
    }

    await updateUser(session.user.userId, command)
  })

export const resetPassword = async (email: string, userEnv: Environment | undefined) =>
  withServerResponse('resetPassword', async () => {
    const env = userEnv || Environment.BC
    const user = await getUserByEmail(email)

    if (user?.accounts.find((a) => a.environment === env && a.status === UserStatus.SUSPENDED)) {
      throw new Error(NOT_AUTHORIZED)
    }

    if (!user || user.accounts.every((a) => a.status !== UserStatus.ACTIVE)) {
      const activation = await activateEmail(email, env, true)
      if (activation.success) {
        return activation.data
      } else {
        throw new Error(activation.errorMessage)
      }
    } else {
      if (user) {
        const resetToken = generateResetToken()
        const payload = {
          email,
          resetToken,
          exp: Math.round(Date.now() / TIME_IN_MS) + HOUR, // 1 hour expiration
        }

        const token = jwt.sign(payload, process.env.NEXTAUTH_SECRET as string)
        await updateUserResetTokenForEmail(email, hashResetToken(resetToken))
        await sendResetPassword(email, token, env)
      }
    }
  })

const isActivationAutorhizedCommon = async (
  email: string,
  environment: Environment,
): Promise<{
  user: NonNullable<Awaited<ReturnType<typeof getUserByEmail>>>
  account: NonNullable<Awaited<ReturnType<typeof getAccountById>>> & { organizationVersionId: string }
}> => {
  const user = await getUserByEmail(email.toLowerCase())
  const account = await getAccountById(user?.accounts.find((a) => a.environment === environment)?.id || '')

  if (
    !user ||
    !account ||
    !account.organizationVersionId ||
    account.status === UserStatus.ACTIVE ||
    account.status === UserStatus.SUSPENDED
  ) {
    throw new Error(NOT_AUTHORIZED)
  }

  const accountOrgaVersion = await getOrganizationVersionForRightsCheck(account.organizationVersionId)
  if (!accountOrgaVersion || (!accountOrgaVersion.activatedLicence && environment === Environment.BC)) {
    throw new Error(NOT_AUTHORIZED)
  }

  return {
    user,
    account: { ...account, organizationVersionId: account.organizationVersionId },
  }
}

export const checkCourseActivation = async (email: string, sessionCode: string, environment: Environment) =>
  withServerResponse('activateEmailForCourse', async () => {
    if (!isCourseEnvironment(environment)) {
      throw Error(NOT_AUTHORIZED)
    }
    const { user, account } = await isActivationAutorhizedCommon(email.trim().toLowerCase(), environment)
    const activationCount = await organizationVersionActiveAccountsCount(account.organizationVersionId)
    if (activationCount) {
      throw Error(NOT_AUTHORIZED)
    }

    const courseSession = await prismaClient.courseSession.findFirst({
      where: {
        environment,
        code: sessionCode.trim(),
        OR: [
          {
            traineeOrganizations: {
              some: {
                organizationVersion: { userAccounts: { some: { user: { email: user.email } } } },
              },
            },
          },
          {
            professorOrganization: { userAccounts: { some: { user: { email: user.email } } } },
          },
        ],
      },
      select: { id: true },
    })

    if (!courseSession) {
      throw Error(NOT_AUTHORIZED)
    }

    return { user, account }
  })

export const activateEmailForCourse = async (
  email: string,
  sessionCode: string,
  password: string,
  environment: Environment,
) =>
  withServerResponse('activateEmailForCourse', async () => {
    const checkCourseActivationResponse = await checkCourseActivation(email, sessionCode, environment)
    if (!checkCourseActivationResponse.success) {
      throw new Error(NOT_AUTHORIZED)
    }

    const { user, account } = checkCourseActivationResponse.data
    const passwordValidation = computePasswordValidation(password)
    if (!Object.values(passwordValidation).every((value) => value)) {
      throw new Error('Password invalid')
    }

    await prismaClient.$transaction(
      async (transaction) => {
        await validateUser(account.id, transaction)
        await updateUserPasswordForEmail(user.email, password, environment, transaction)
        await updateAccount(account.id, { role: Role.ADMIN }, {}, transaction)
      },
      {
        isolationLevel: 'Serializable',
      },
    )
    try {
      await sendAccountActivatedEmail(user.email, environment)
    } catch (error) {
      console.error('activateEmailForCourse: failed to send account activation email', {
        userId: user.id,
        accountId: account.id,
        environment,
        error,
      })
    }
  })

export const activateEmail = async (email: string, userEnv: Environment, fromReset: boolean = false) =>
  withServerResponse('activateEmail', async () => {
    if (isCourseEnvironment(userEnv)) {
      throw new Error(NOT_AUTHORIZED)
    }

    const { user, account } = await isActivationAutorhizedCommon(email, userEnv)

    if (
      (await organizationVersionActiveAccountsCount(account.organizationVersionId)) &&
      account.status !== UserStatus.VALIDATED
    ) {
      if (!hasOrganizationVersion(account)) {
        throw new Error(NOT_AUTHORIZED)
      }
      const accounts = await getAccountFromUserOrganization(accountWithUserToUserSession(account))
      const approverEmails = accounts
        .filter((a) => (a.role === Role.GESTIONNAIRE || a.role === Role.ADMIN) && a.status === UserStatus.ACTIVE)
        .map((a) => a.user.email)

      if (approverEmails.length === 0) {
        throw new Error(NOT_AUTHORIZED)
      }

      await sendActivationRequest(approverEmails, email.toLowerCase(), `${user.firstName} ${user.lastName}`)

      await updateAccount(account.id, {
        status: UserStatus.PENDING_REQUEST,
        activationRequestedAt: null,
      })

      return REQUEST_SENT
    } else {
      await prismaClient.$transaction(async (transaction) => {
        if (!account.organizationVersionId) {
          throw new Error(NOT_AUTHORIZED)
        }
        await checkIfOtherAccountHasReservationActivation(account.id, account.organizationVersionId, transaction)
        await validateUser(account.id, transaction)
        await updateAccount(
          account.id,
          {
            activationRequestedAt: new Date(),
          },
          undefined,
          transaction,
        )
      })
      await sendActivation(email, fromReset, userEnv)

      return EMAIL_SENT
    }
  })

export const getUserSettings = async () =>
  withServerResponse('getUserSettings', async () => {
    const session = await auth()
    if (!session || !session.user) {
      return null
    }
    return getUserApplicationSettings(session.user.accountId)
  })

export const getUserSource = async () =>
  withServerResponse('getUserSource', async () => {
    const session = await auth()
    if (!session || !session.user) {
      return null
    }

    return (await getUserSourceById(session.user.userId))?.source
  })

export const updateUserSettings = async (command: EditSettingsCommand) =>
  withServerResponse('updateUserSettings', async () => {
    const session = await auth()
    if (!session || !session.user) {
      throw new Error(NOT_AUTHORIZED)
    }
    await updateUserApplicationSettings(session.user.accountId, command)
  })

export const getUserCheckedItems = async () =>
  withServerResponse('getUserCheckedItems', async () => {
    const session = await auth()
    if (!session || !session.user) {
      return []
    }
    return getUsersCheckedSteps(session.user.accountId)
  })

export const addUserChecklistItem = async (step: UserChecklist) =>
  withServerResponse('addUserChecklistItem', async () => {
    const session = await dbActualizedAuth()
    if (!session || !session.user || !environmentsWithChecklist.includes(session.user.environment)) {
      return
    }

    const isCR = await isOrganizationVersionCR(session.user.organizationVersionId)
    const checklist = getUserCheckList(session.user.role, !!isCR, session.user.level)
    if (!Object.values(checklist).includes(step)) {
      return
    }

    await createOrUpdateUserCheckedStep(session.user.accountId, step)

    const userChecklist = await getUserCheckedItems()
    if (userChecklist.success && userChecklist.data.length === Object.values(checklist).length - 1) {
      setTimeout(
        async () => {
          await finalizeUserChecklist(session.user.accountId)
        },
        1 * MIN * TIME_IN_MS,
      )
    }
  })

export const sendAddedUsersAndProccess = async (results: Record<string, string>[], env: Environment) =>
  withServerResponse('sendAddedUsersAndProccess', async () => {
    sendAddedUsersByFile(results, env)
    processUsers(results, new Date())
  })

export const verifyPasswordAndProcessUsers = async (uuid: string) =>
  withServerResponse('verifyPasswordAndProcessUsers', async () => uuid === process.env.ADMIN_PASSWORD)

export const getFormationFormStart = async (userId: string) =>
  withServerResponse('getFormationFormStart', async () => getUserFormationFormStart(userId))

export const startFormationForm = async (userId: string, date: Date) =>
  withServerResponse('startFormationForm', async () => startUserFormationForm(userId, date))

export const changeUserRoleOnOnboarding = async () =>
  withServerResponse('changeUserRoleOnOnboarding', async () => {
    const session = await auth()
    if (!session || !session.user) {
      return
    }

    const newRole = session.user.level ? Role.ADMIN : getRoleToSetForUntrained(Role.ADMIN, session.user.environment)
    await changeAccountRole(session.user.accountId, newRole)
  })

export const lowercaseUsersEmails = async () => {
  const users = await getUsers()

  const duplicated = users.filter(
    (user) => users.filter((u) => u.email.toLowerCase() === user.email.toLowerCase()).length > 1,
  )
  if (duplicated.length > 1) {
    const emails = duplicated.map((user) => user.email)
    console.log(`Migration impossible, il existe ${emails.length} adresses mail dupliquées : `)
    emails.sort((a, b) => a.localeCompare(b)).forEach((email) => console.log(`- ${email}`))
    console.log('Veuillez régler ces conflicts en premier lieu')
  } else {
    const capitalizedUsers = users.filter((user) => user.email !== user.email.toLowerCase())
    await Promise.all(capitalizedUsers.map((user) => updateUser(user.id, { email: user.email.toLowerCase() })))
    console.log(`Fait : ${capitalizedUsers.length} utilisateurs mis à jour`)
  }
}

export const getUserActiveAccounts = async () =>
  withServerResponse('getUserActiveAccounts', async () => {
    const session = await dbActualizedAuth()
    if (!session || !session.user) {
      return []
    }
    const accounts = await getAccountsFromUser(session.user)
    return accounts.filter((account) => account.status === UserStatus.ACTIVE)
  })

export const displayFeedBackForm = async () =>
  withServerResponse('displayFeedBackForm', async () => {
    const session = await auth()
    if (!session || !session.user) {
      return false
    }

    const [userFeedbackDate, activeFeature] = await Promise.all([
      getUserFeedbackDate(session.user.accountId),
      isFeatureActiveForEnvironment(DeactivatableFeature.Feedback, session.user.environment),
    ])

    if (!userFeedbackDate || !activeFeature) {
      return false
    }
    if (!userFeedbackDate.feedbackDate || new Date() > new Date(userFeedbackDate.feedbackDate)) {
      return true
    }
    return false
  })

export const delayFeeback = async () =>
  withServerResponse('delayFeeback', async () => {
    const session = await auth()
    if (!session || !session.user) {
      throw new Error(NOT_AUTHORIZED)
    }
    const now = new Date()
    const feedbackDate = new Date(now.getTime() + Number(process.env.NEXT_PUBLIC_FEEDBACK_TYPEFORM_DELAY))
    updateUserFeedbackDate(session.user.accountId, feedbackDate)
  })

export const answerFeeback = async () =>
  withServerResponse('answerFeeback', async () => {
    const session = await auth()
    if (!session || !session.user) {
      throw new Error(NOT_AUTHORIZED)
    }
    const now = new Date()
    const feedbackDate = new Date(now.getTime() + 10 * YEAR * TIME_IN_MS)
    updateUserFeedbackDate(session.user.accountId, feedbackDate)
  })

export const getAssociationEstablishments = async (identifier: string) =>
  withServerResponse('getAssociationEstablishments', async () => {
    const association = await getAssociationByIdentifier(identifier)
    if (!association) {
      throw new Error(NOT_ASSOCIATION_SIRET)
    }
    if (!association.establishments.length && !association.rna && !association.siren) {
      throw new Error(ASSOCIATION_NO_ESTABLISHMENT)
    }
    return association.establishments
  })

export const signUpWithSiretOrCNC = async (
  email: string,
  siretOrCNC: string,
  environment: Environment,
  selectedSiret?: string,
) =>
  withServerResponse('signUpWithSiretOrCNC', async () => {
    const trimmedEmail = email.trim().toLowerCase()
    const isAccountCreationActiveForEnv = await getDeactivableFeatureRestrictions(DeactivatableFeature.Creation)
    if (
      isAccountCreationActiveForEnv?.active &&
      isAccountCreationActiveForEnv.deactivatedEnvironments?.includes(environment)
    ) {
      throw new Error(NOT_AUTHORIZED)
    }

    const alreadyCreatedAccount = await getAccountByEmailAndEnvironment(trimmedEmail, environment)
    const isAccountAlreadyLinkedToOrga =
      alreadyCreatedAccount &&
      alreadyCreatedAccount.organizationVersionId &&
      ([UserStatus.ACTIVE, UserStatus.PENDING_REQUEST, UserStatus.VALIDATED] as UserStatus[]).includes(
        alreadyCreatedAccount.status,
      )

    if (alreadyCreatedAccount?.status === UserStatus.SUSPENDED) {
      throw new Error(NOT_AUTHORIZED)
    }
    if (isAccountAlreadyLinkedToOrga) {
      // Pour Tilt, on fait la même gestion que pour BC+ dans ce cas là
      if (environment === Environment.TILT && alreadyCreatedAccount.status !== UserStatus.ACTIVE) {
        const activation = await activateEmail(trimmedEmail, environment)
        if (!activation.success) {
          throw new Error(activation.errorMessage)
        }
        return activation.data
      }
      throw new Error(NOT_AUTHORIZED)
    }

    let association: Awaited<ReturnType<typeof getAssociationByIdentifier>> = null
    let tiltIdentifier = ''
    const isTiltSiret = environment === Environment.TILT && /^\d{14}$/.test(siretOrCNC.trim())
    if (environment === Environment.TILT) {
      association = await getAssociationByIdentifier(siretOrCNC)
      if (!association) {
        throw new Error(NOT_ASSOCIATION_SIRET)
      }
      const fallbackIdentifier = association.rna || association.siren
      if (isTiltSiret) {
        tiltIdentifier = association.identifier
      } else if (association.establishments.length) {
        if (
          !selectedSiret ||
          !association.establishments.some((establishment) => establishment.siret === selectedSiret)
        ) {
          throw new Error(ASSOCIATION_ESTABLISHMENT_REQUIRED)
        }
        tiltIdentifier = selectedSiret
      } else if (fallbackIdentifier && !selectedSiret) {
        tiltIdentifier = fallbackIdentifier
      } else {
        throw new Error(ASSOCIATION_NO_ESTABLISHMENT)
      }
    }

    let user = (await getUserByEmail(trimmedEmail)) as UserWithAccounts
    let organization = null
    let account = null

    if (!user) {
      user = (await addUser({
        email: trimmedEmail,
        firstName: '',
        lastName: '',
        accounts: {
          create: {
            status: UserStatus.IMPORTED,
            role: Role.DEFAULT,
            environment,
          },
        },
      })) as UserWithAccounts
      account = user?.accounts[0]
    } else {
      account =
        alreadyCreatedAccount ||
        ((await addAccount({
          user: { connect: { id: user.id } },
          role: Role.DEFAULT,
          environment,
          status: UserStatus.IMPORTED,
        })) as AccountWithUser)
    }
    if (!user || !account) {
      throw new Error(NOT_AUTHORIZED)
    }

    let organizationVersion = null

    if (environment === Environment.CUT) {
      const CNC = await findCncByCncCode(siretOrCNC)
      if (CNC) {
        organization = await getRawOrganizationBySiteCNC(siretOrCNC)
        organizationVersion = organization?.id
          ? await getOrganizationVersionByOrganizationIdAndEnvironment(organization.id, environment)
          : null

        if (!organizationVersion) {
          organizationVersion = await createOrganizationWithVersion(
            { name: CNC.nom || '' },
            { environment: environment },
          )

          await addSite({
            name: CNC.nom || '',
            postalCode: CNC.codeInsee || '',
            city: CNC.commune || '',
            cnc: {
              connectOrCreate: {
                create: {},
                where: {
                  id: CNC.id,
                },
              },
            },
            organization: { connect: { id: organizationVersion.organizationId } },
          })
        }
      }
    }

    if (!organizationVersion && siretOrCNC.length < 9) {
      // Too small to be a SIRET/SIREN or RNA and not a CNC in our DB
      throw new Error(UNKNOWN_SIRET_OR_CNC)
    }

    if (!organizationVersion) {
      let companyName = ''
      let organizationIdentifier = siretOrCNC
      const hasTiltSiret = environment === Environment.TILT && /^\d{14}$/.test(tiltIdentifier)
      if (association) {
        companyName = association.name
        organizationIdentifier = tiltIdentifier
      }

      if (hasTiltSiret) {
        const organizations = await getRawOrganizationsBySiret(organizationIdentifier)
        if (organizations.length > 1) {
          console.error('signUpWithSiretOrCNC: multiple organizations found for SIRET', organizationIdentifier)
          throw new Error(NOT_AUTHORIZED)
        }
        organization = organizations[0] ?? null
      } else {
        organization = await getRawOrganizationBySiret(organizationIdentifier)
      }

      if (environment === Environment.CUT && !organization?.id) {
        companyName = (await getCompanyName(siretOrCNC)) || ''

        if (companyName === '') {
          console.error('Company name not found for siretOrCNC:', siretOrCNC)
          throw new Error(UNKNOWN_SIRET_OR_CNC)
        }
      }

      if (organization?.id) {
        organizationVersion = await getOrganizationVersionByOrganizationIdAndEnvironment(organization.id, environment)
      } else {
        try {
          organizationVersion = await createOrganizationWithVersion(
            {
              wordpressId: organizationIdentifier,
              name: companyName,
              ...(hasTiltSiret && { siret: organizationIdentifier }),
              ...(association?.siren && { siren: association.siren }),
              ...(association?.rna && { rna: association.rna }),
            },
            { environment: environment },
          )
        } catch (error) {
          if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
            throw error
          }
          organization = await getRawOrganizationByWordpressId(organizationIdentifier)
          if (!organization) {
            throw error
          }
          organizationVersion = await getOrganizationVersionByOrganizationIdAndEnvironment(organization.id, environment)
        }
      }
    }

    if (!organizationVersion) {
      throw new Error(NOT_AUTHORIZED)
    }

    const newOrganizationRole: Role =
      isTilt(environment) || (isBC(environment) && !user.level) ? Role.GESTIONNAIRE : Role.ADMIN

    const { accounts, hasActiveAccounts } = await prismaClient.$transaction(async (transaction) => {
      await checkIfOtherAccountHasReservationActivation(account.id, organizationVersion.id, transaction)

      if (organization && association) {
        const identifiersMatch = await fillOrganizationAssociationIdentifiers(organization.id, association, transaction)
        if (!identifiersMatch) {
          console.error('signUpWithSiretOrCNC: association identifiers mismatch', { organizationId: organization.id })
          throw new Error(ASSOCIATION_IDENTIFIERS_MISMATCH)
        }
      }

      const accounts = await getAccountsFromOrganization(organizationVersion.id, transaction)
      const hasActiveAccounts = accounts.some((member) => member.status === UserStatus.ACTIVE)

      await updateAccount(
        account.id,
        {
          organizationVersion: { connect: { id: organizationVersion.id } },
          status: hasActiveAccounts ? UserStatus.PENDING_REQUEST : UserStatus.VALIDATED,
          role: hasActiveAccounts ? Role.DEFAULT : newOrganizationRole,
          activationRequestedAt: hasActiveAccounts ? null : new Date(),
        },
        undefined,
        transaction,
      )

      return { accounts, hasActiveAccounts }
    })

    if (hasActiveAccounts) {
      await sendActivationRequest(
        accounts
          .filter((member) => member.role === Role.GESTIONNAIRE || member.role === Role.ADMIN)
          .map((member) => member.user.email),
        trimmedEmail,
        `${user.firstName} ${user.lastName}`,
        environment,
      )
      return REQUEST_SENT
    } else {
      await sendActivation(trimmedEmail, false, environment)
    }
    return EMAIL_SENT
  })

export const signUpWithSchool = async (email: string, country: Country, school: School, environment: Environment) =>
  withServerResponse('signUpWithSchool', async () => {
    const trimmedEmail = email.trim().toLowerCase()
    if (!school) {
      throw new Error(NOT_AUTHORIZED)
    }
    if (country === Country.FRANCE && !school.identifiant_de_l_etablissement) {
      throw new Error(UNKNOWN_SCHOOL)
    }
    const deactivatedFeaturesRestrictions = await getDeactivableFeatureRestrictions(DeactivatableFeature.Creation)
    if (
      deactivatedFeaturesRestrictions?.active &&
      deactivatedFeaturesRestrictions.deactivatedEnvironments?.includes(environment)
    ) {
      throw new Error(NOT_AUTHORIZED)
    }

    const accountAlreadyCreated = await getAccountByEmailAndEnvironment(trimmedEmail, environment)
    if (accountAlreadyCreated && accountAlreadyCreated.organizationVersionId) {
      throw new Error(NOT_AUTHORIZED)
    }

    let user = (await getUserByEmail(trimmedEmail)) as UserWithAccounts
    let organization = null
    let account = null

    if (!user) {
      user = (await addUser({
        email: trimmedEmail,
        level: Level.Initial,
        firstName: '',
        lastName: '',
        accounts: {
          create: {
            status: UserStatus.PENDING_REQUEST,
            role: Role.DEFAULT,
            environment,
          },
        },
      })) as UserWithAccounts
      account = user?.accounts[0]
    } else {
      account =
        accountAlreadyCreated ||
        ((await addAccount({
          user: { connect: { id: user.id } },
          role: Role.DEFAULT,
          environment,
          status: UserStatus.PENDING_REQUEST,
        })) as AccountWithUser)
    }
    if (!user || !account) {
      throw new Error(NOT_AUTHORIZED)
    }

    let organizationVersion = null

    organization = school.identifiant_de_l_etablissement
      ? await getRawOrganizationBySiteEstablishmentId(school.identifiant_de_l_etablissement)
      : null
    organizationVersion = organization?.id
      ? await getOrganizationVersionByOrganizationIdAndEnvironment(organization.id, environment)
      : null

    if (!organizationVersion) {
      organizationVersion = await createOrganizationWithVersion(
        { name: school.nom_etablissement || '' },
        { environment: environment },
      )

      await addSite({
        name: school.nom_etablissement || '',
        postalCode: school.code_postal || '',
        establishmentId: school.identifiant_de_l_etablissement,
        establishmentYear: school.date_ouverture?.slice(0, 4) || '',
        country,
        city: school.city || school.adresse_3?.slice(5) || '',
        academy: school.libelle_academie,
        establishmentType: school?.libelle_nature ? establishmentTypeMap[school.libelle_nature] : undefined,
        organization: { connect: { id: organizationVersion.organizationId } },
      })
    }

    if (!organizationVersion) {
      throw new Error(NOT_AUTHORIZED)
    }

    await updateAccount(account.id, {
      role: organization?.id ? Role.DEFAULT : Role.ADMIN,
      organizationVersion: { connect: { id: organizationVersion.id } },
    })

    if (organization?.id) {
      const createdAccount = (await getAccountById(account.id || '')) as AccountWithUser
      const accounts = await getAccountFromUserOrganization(accountWithUserToUserSession(createdAccount))

      await sendActivationRequest(
        accounts.filter((a) => a.role === Role.GESTIONNAIRE || a.role === Role.ADMIN).map((a) => a.user.email),
        trimmedEmail,
        `${user.firstName} ${user.lastName}`,
        environment,
      )

      return REQUEST_SENT
    } else {
      await validateUser(account.id)
      await updateAccount(account.id, { activationRequestedAt: new Date() })
      await sendActivation(trimmedEmail, false, environment)
    }
    return EMAIL_SENT
  })
