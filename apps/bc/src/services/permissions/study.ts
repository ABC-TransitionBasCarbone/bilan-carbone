import { getAccountById } from '@/db/account'
import { getDocumentById } from '@/db/document'
import { getOrganizationVersionForRightsCheck, getOrganizationVersionsByOrganizationId } from '@/db/organization'
import { FullStudy, getStudyById, MinimalStudyForRights } from '@/db/study'
import { getAccountByIdWithAllowedStudies, UserWithAllowedStudies } from '@/db/user'
import { canEditOrganizationVersion, hasActiveLicence, isInOrgaOrParent } from '@/utils/organization'
import {
  getAccountRoleOnStudy,
  getDuplicableEnvironments,
  getUserRoleOnPublicStudy,
  hasEditionRights,
  hasSufficientLevel,
  isProfessorOnStudy,
  StudyWithRoleFields,
} from '@/utils/study'
import type { Prisma, Study, User } from '@abc-transitionbascarbone/common/db'
import {
  DeactivatableFeature,
  Environment,
  Level,
  Role,
  StudyRole,
  UserStatus,
} from '@abc-transitionbascarbone/common/db/enums'
import { isCourseEnvironment } from '@abc-transitionbascarbone/common/utils/environments'
import { UserSession } from 'next-auth'
import { dbActualizedAuth } from '../auth'
import { isDeactivableFeatureActiveForEnvironment } from '../serverFunctions/deactivableFeatures'
import { getUserActiveAccounts } from '../serverFunctions/user'
import { canAccessAllCourseEmissionFactorVersions } from './emissionFactorVersions'
import {
  canCreateStudyOnlyAsAdministrator,
  canCreateStudyWithoutSpecificRights,
  hasAccessToEmissionFactorVersionSelection,
  isTilt,
} from './environment'
import { hasAccessToDuplicateStudy, isTiltSimplified } from './environmentAdvanced'
import { isTiltSimplifiedFeatureActive } from './environmentFeature'
import { isInOrgaOrParentFromId } from './organization'
import { isAdminOnStudyOrga } from './study.utils'

export const canReadStudy = async (user: UserSession | UserWithAllowedStudies, studyId: string) => {
  if (!user) {
    return false
  }

  const study = await getStudyById(studyId, user.organizationVersionId)

  if (!study) {
    return false
  }

  if (
    isProfessorOnStudy(user, study) ||
    isAdminOnStudyOrga(user, study.organizationVersion) ||
    (study.isPublic && isInOrgaOrParent(user.organizationVersionId, study.organizationVersion))
  ) {
    return true
  }

  let allowedStudiesId: string[]
  if ('allowedStudies' in user) {
    allowedStudiesId = [
      ...user.allowedStudies.map((allowedStudy) => allowedStudy.studyId),
      ...user.contributors.map((contributor) => contributor.studyId),
    ]
  } else {
    const accountWithAllowedStudies = await getAccountByIdWithAllowedStudies(user.accountId)
    if (!accountWithAllowedStudies) {
      return false
    }
    allowedStudiesId = [
      ...accountWithAllowedStudies.allowedStudies.map((allowedStudy) => allowedStudy.studyId),
      ...accountWithAllowedStudies.contributors.map((contributor) => contributor.studyId),
    ]
  }

  if (allowedStudiesId.some((allowedStudiesId) => allowedStudiesId === study.id)) {
    return true
  }

  return false
}

export const filterAllowedStudies = async (user: UserSession, studies: Study[]) => {
  const userWithAllowedStudies = await getAccountByIdWithAllowedStudies(user.accountId)

  const allowedStudies = await Promise.all(
    studies.map(async (study) => ((await canReadStudy(userWithAllowedStudies, study.id)) ? study : null)),
  )
  return allowedStudies.filter((study) => study !== null)
}

export const canCreateAStudy = async (
  user: Pick<UserSession, 'level' | 'role' | 'organizationVersionId' | 'environment' | 'accountId'>,
  simplified: boolean = false,
) => {
  if (isCourseEnvironment(user.environment)) {
    const account = await getAccountById(user.accountId)
    if (
      !account ||
      account.status !== UserStatus.ACTIVE ||
      !account.organizationVersion ||
      !hasActiveLicence(account.organizationVersion)
    ) {
      return false
    }

    return true
  }

  if (simplified && !user.level && isTilt(user.environment)) {
    const isTiltSimplifiedActive = await isTiltSimplifiedFeatureActive(user.environment)
    if (!isTiltSimplifiedActive) {
      return false
    }
  }

  const canCreateAdvancedStudy =
    !!user.level &&
    user.role !== Role.DEFAULT &&
    (user.role === Role.ADMIN || !canCreateStudyOnlyAsAdministrator(user.environment))

  return (
    !!user.organizationVersionId &&
    (canCreateAdvancedStudy || canCreateStudyWithoutSpecificRights(user.environment, simplified))
  )
}

const canCreateSpecificStudyCommon = async (
  accountId: string,
  organizationVersionId: string,
  simplified: boolean = false,
) => {
  const dbAccount = await getAccountById(accountId)

  if (!dbAccount) {
    return { allowed: false }
  }

  if (!(await isInOrgaOrParentFromId(dbAccount.organizationVersionId, organizationVersionId))) {
    return { allowed: false }
  }

  const organizationVersion = await getOrganizationVersionForRightsCheck(organizationVersionId)
  if (!organizationVersion || !hasActiveLicence(organizationVersion)) {
    return { allowed: false }
  }

  return {
    allowed: await canCreateAStudy(
      {
        ...dbAccount,
        level: dbAccount.user.level,
        accountId: dbAccount.id,
      },
      simplified,
    ),
    account: dbAccount,
  }
}

const canCreateSpecificStudySimplified = async (accountId: string, organizationVersionId: string) => {
  const { allowed } = await canCreateSpecificStudyCommon(accountId, organizationVersionId, true)
  return allowed
}

const canCreateSpecificStudyBC = async (
  accountId: string,
  study: Prisma.StudyCreateInput,
  organizationVersionId: string,
) => {
  const { allowed: commonRights, account: dbAccount } = await canCreateSpecificStudyCommon(
    accountId,
    organizationVersionId,
  )

  if (!commonRights || !dbAccount || !hasSufficientLevel(dbAccount.user.level, study.level, dbAccount.environment)) {
    return false
  }

  return true
}

const canCreateSpecificStudyTilt = async (
  accountId: string,
  study: Prisma.StudyCreateInput,
  organizationVersionId: string,
) => {
  if (study.simplified) {
    return canCreateSpecificStudySimplified(accountId, organizationVersionId)
  }
  return canCreateSpecificStudyBC(accountId, study, organizationVersionId)
}

export const canCreateSpecificStudy = async (
  user: UserSession,
  study: Prisma.StudyCreateInput,
  organizationVersionId: string,
) => {
  switch (user.environment) {
    case Environment.CLICKSON:
    case Environment.CUT:
      return canCreateSpecificStudySimplified(user.accountId, organizationVersionId)
    case Environment.TILT:
    case Environment.COURSE_TILT:
      return canCreateSpecificStudyTilt(user.accountId, study, organizationVersionId)
    case Environment.BC:
    case Environment.COURSE_BC:
      return canCreateSpecificStudyBC(user.accountId, study, organizationVersionId)
    default:
      return false
  }
}

const canEditStudy = async (user: UserSession, study: FullStudy) => {
  if (study.receivedCorrectionDelivery) {
    return false
  }

  const organizationVersion = await getOrganizationVersionForRightsCheck(
    study.organizationVersion.parentId ? study.organizationVersion.parentId : study.organizationVersionId,
  )
  if (!organizationVersion) {
    return false
  }

  if (!hasActiveLicence(organizationVersion)) {
    return false
  }

  if (isAdminOnStudyOrga(user, study.organizationVersion)) {
    return true
  }

  const userRightsOnStudy = getAccountRoleOnStudy(user, study)
  if (!userRightsOnStudy || !hasEditionRights(userRightsOnStudy)) {
    return false
  }

  return true
}

export const canChangePublicStatus = async (user: UserSession, study: FullStudy) => {
  return canEditStudy(user, study)
}

export const canUpgradeSourceVersion = async (user: UserSession, study: FullStudy) => {
  if (
    isCourseEnvironment(user.environment) &&
    !(await canAccessAllCourseEmissionFactorVersions(user.organizationVersionId, user.environment, user.role))
  ) {
    return false
  }

  return canEditStudy(user, study)
}

export const canChangeDates = async (user: UserSession, study: FullStudy) => {
  return canEditStudy(user, study)
}

export const canChangeSites = async (user: UserSession, study: FullStudy) => {
  return canEditStudy(user, study)
}

export const canChangeLevel = async (user: UserSession, study: FullStudy, level: Level) => {
  if (!(await canEditStudy(user, study))) {
    return false
  }

  if (!hasSufficientLevel(user.level, level, user.environment)) {
    return false
  }

  return true
}

export const canChangeResultsUnit = async (user: UserSession, study: FullStudy) => {
  return canEditStudy(user, study)
}

export const canChangeName = async (user: UserSession, study: FullStudy) => {
  return canEditStudy(user, study)
}

export const canChangeOpeningHours = async (user: UserSession, study: FullStudy) => {
  return canEditStudy(user, study)
}

// Do not export this method directly, should go through NEWGetAccountRoleOnStudy
const getRoleIfHasAccess = (user: UserSession, minimalStudy: MinimalStudyForRights, overrideRole?: StudyRole) => {
  if (isTiltSimplified(minimalStudy.organizationVersion.environment, minimalStudy.simplified)) {
    return StudyRole.Editor
  }

  return hasSufficientLevel(user.level, minimalStudy.level, user.environment) &&
    hasActiveLicence(minimalStudy.organizationVersion)
    ? (overrideRole ?? StudyRole.Validator)
    : StudyRole.Reader
}

export const NEWGetAccountRoleOnStudy = (user: UserSession, minimalStudy: MinimalStudyForRights): StudyRole | null => {
  if (isProfessorOnStudy(user, minimalStudy)) {
    return StudyRole.Validator
  }

  const right = minimalStudy.allowedUsers.find((right) => right.account.id === user.accountId)

  if (
    isTiltSimplified(minimalStudy.organizationVersion.environment, minimalStudy.simplified) &&
    (isInOrgaOrParent(user.organizationVersionId, minimalStudy.organizationVersion) || right)
  ) {
    return StudyRole.Editor
  }

  if (minimalStudy.receivedCorrectionDelivery) {
    return getAccountRoleOnStudy(user, minimalStudy)
  }

  if (isAdminOnStudyOrga(user, minimalStudy.organizationVersion)) {
    return getRoleIfHasAccess(user, minimalStudy)
  }

  if (right) {
    return getRoleIfHasAccess(user, minimalStudy, right.role)
  }

  if (minimalStudy.isPublic && isInOrgaOrParent(user.organizationVersionId, minimalStudy.organizationVersion)) {
    return getRoleIfHasAccess(user, minimalStudy, getUserRoleOnPublicStudy(user, minimalStudy.level))
  }

  return null
}

export const canAddRightOnStudy = (
  user: UserSession,
  study: MinimalStudyForRights,
  userToAddOnStudy: User | null,
  role: StudyRole,
) => {
  if (userToAddOnStudy && user.accountId === userToAddOnStudy.id) {
    return false
  }

  if (!userToAddOnStudy && role !== StudyRole.Reader) {
    return false
  }

  const userRoleOnStudy = NEWGetAccountRoleOnStudy(user, study)

  if (!userRoleOnStudy || userRoleOnStudy === StudyRole.Reader) {
    return false
  }

  if (role === StudyRole.Validator && userRoleOnStudy !== StudyRole.Validator) {
    return false
  }

  return true
}

export const canAddContributorOnStudy = (user: UserSession, study: FullStudy) => {
  if (study.receivedCorrectionDelivery) {
    return false
  }

  if (isAdminOnStudyOrga(user, study.organizationVersion)) {
    return true
  }

  const userRightsOnStudy = getAccountRoleOnStudy(user, study)
  if (!userRightsOnStudy || userRightsOnStudy === StudyRole.Reader) {
    return false
  }

  return true
}

export const canDeleteStudy = async (studyId: string) => {
  const session = await dbActualizedAuth()

  if (!session) {
    return false
  }

  const study = await getStudyById(studyId, session.user.organizationVersionId)

  if (!study || study.receivedCorrectionDelivery) {
    return false
  }

  if (study.createdById === session.user.accountId) {
    return true
  }

  const accountRoleOnStudy = getAccountRoleOnStudy(session.user, study)

  if (accountRoleOnStudy && accountRoleOnStudy === StudyRole.Validator) {
    return true
  }

  return false
}

export const canDuplicateStudy = async (studyId: string) => {
  const session = await dbActualizedAuth()

  if (!session) {
    return false
  }

  const study = await getStudyById(studyId, session.user.organizationVersionId)

  if (!study) {
    return false
  }

  if (!hasAccessToDuplicateStudy(session.user.environment, study.simplified)) {
    return false
  }

  const canEditOrga = canEditOrganizationVersion(session.user, study.organizationVersion)
  if (!canEditOrga) {
    return false
  }

  const accountRoleOnStudy = getAccountRoleOnStudy(session.user, study)
  if (!accountRoleOnStudy || accountRoleOnStudy !== StudyRole.Validator) {
    return false
  }

  return true
}

export const getEnvironmentsForDuplication = async (studyId: string) => {
  const [canDuplicate, session] = await Promise.all([canDuplicateStudy(studyId), dbActualizedAuth()])
  if (!canDuplicate || !session) {
    return []
  }

  const [study, userAccounts] = await Promise.all([
    getStudyById(studyId, session.user.organizationVersionId),
    getUserActiveAccounts(),
  ])
  if (
    !study ||
    (study.organizationVersionId !== session.user.organizationVersionId &&
      study.organizationVersion.parentId !== session.user.organizationVersionId) ||
    !userAccounts.success ||
    !userAccounts.data.length
  ) {
    return []
  }

  const eligibleOrganizationVersions = await getOrganizationVersionsByOrganizationId(
    study.organizationVersion.organization.id,
  )

  const versionIds = eligibleOrganizationVersions.map((organizationVersion) => organizationVersion.id)
  const parentsIds = eligibleOrganizationVersions.map((organizationVersion) => organizationVersion.parentId)

  const eligibleEnvironments = getDuplicableEnvironments(session.user.environment)
  return userAccounts.data
    .filter(
      (userAccount) =>
        // environments match
        eligibleEnvironments.includes(userAccount.environment) &&
        // user is within an organization
        userAccount.organizationVersionId &&
        // Account's organizationVersion is amongst the eligible organisation version for the study
        (versionIds.includes(userAccount.organizationVersionId) ||
          // OR account's organizationVersion is the study parent's organization AND is from the same environment (no cross-environment duplication for cr clients #1897)
          (parentsIds.includes(userAccount.organizationVersionId) &&
            userAccount.environment === study.organizationVersion.environment)),
    )
    .map((eligibleEnvironment) => eligibleEnvironment.environment)
}

export const filterStudyEmissionSources = (user: UserSession, study: FullStudy) => {
  const availableSubPosts = study.contributors
    .filter((contributor) => contributor.account.user.email === user.email)
    .map((contributor) => contributor.subPost)

  return {
    ...study,
    emissionSources: study.emissionSources.filter((emissionSource) =>
      availableSubPosts.includes(emissionSource.subPost),
    ),
  }
}

export const canReadStudyDetail = async (user: UserSession, study: StudyWithRoleFields) => {
  const studyRight = await canReadStudy(user, study.id)
  if (!studyRight) {
    return false
  }

  if (
    isProfessorOnStudy(user, study) ||
    isAdminOnStudyOrga(user, study.organizationVersion) ||
    (study.isPublic && isInOrgaOrParent(user.organizationVersionId, study.organizationVersion))
  ) {
    return true
  }

  const userRightsOnStudy = study.allowedUsers.find((right) => right.account.user.email === user.email)
  if (!userRightsOnStudy) {
    return false
  }

  return true
}

export const canAccessStudyFlows = async (studyId: string) => {
  const session = await dbActualizedAuth()

  if (!session || !session.user) {
    return false
  }

  const study = await getStudyById(studyId, session.user.organizationVersionId)
  if (!study || !getAccountRoleOnStudy(session.user, study)) {
    return false
  }

  return true
}

export const canEditStudyFlows = async (studyId: string) => {
  const session = await dbActualizedAuth()
  if (!session) {
    return false
  }
  const study = await getStudyById(studyId, session.user.organizationVersionId)

  if (!study) {
    return false
  }

  const userRoleOnStudy = getAccountRoleOnStudy(session.user, study)
  if (!userRoleOnStudy || userRoleOnStudy === StudyRole.Reader) {
    return false
  }

  return true
}

export const canAccessFlowFromStudy = async (documentId: string, studyId: string) => {
  if (!(await canAccessStudyFlows(studyId))) {
    return false
  }

  const document = await getDocumentById(documentId)

  if (!document || document?.studyId !== studyId) {
    return false
  }

  return true
}

export const hasAccessToFormationStudy = async (userAccount: Prisma.AccountCreateInput) => {
  const isFormationStudyFeatureActive = await isDeactivableFeatureActiveForEnvironment(
    DeactivatableFeature.FormationStudy,
    userAccount.environment,
  )
  return isFormationStudyFeatureActive.success && isFormationStudyFeatureActive.data
}

export const hasReadAccessOnStudy = async (studyId: string, session?: { user: UserSession }) => {
  const actualSession = session ?? (await dbActualizedAuth())
  if (!actualSession || !actualSession.user) {
    return false
  }

  return canReadStudy(actualSession.user, studyId)
}

export const hasEditAccessOnStudy = async (studyId: string, session?: { user: UserSession }) => {
  const actualSession = session ?? (await dbActualizedAuth())
  if (!actualSession || !actualSession.user) {
    return false
  }

  const study = await getStudyById(studyId, actualSession.user.organizationVersionId)
  if (!study) {
    return false
  }

  return canEditStudy(actualSession.user, study)
}

export const canSelectEmissionFactorVersions = async (
  organizationVersionId: string | null,
  environment: Environment,
  role: Role,
  tx?: Prisma.TransactionClient,
) => {
  return !!(
    organizationVersionId &&
    hasAccessToEmissionFactorVersionSelection(environment) &&
    (isCourseEnvironment(environment)
      ? await canAccessAllCourseEmissionFactorVersions(organizationVersionId, environment, role, tx)
      : role === Role.SUPER_ADMIN)
  )
}
