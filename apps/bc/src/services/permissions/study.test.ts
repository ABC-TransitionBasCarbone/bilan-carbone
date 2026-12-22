import * as dbAccountModule from '@/db/account'
import * as dbCourseSessionModule from '@/db/courseSession'
import * as dbOrganizationModule from '@/db/organization'
import * as dbStudyModule from '@/db/study'
import { mockedOrganizationVersionId } from '@/tests/utils/models/organization'
import {
  getMockedAllowedUser,
  getMockedFullStudy,
  getMockedMinimalStudy,
  getMockedStudyCreateInput,
} from '@/tests/utils/models/study'
import {
  getMockedDbAccount,
  getMockedDbActualizedAuth,
  getMockedDbUser,
  mockedAccountId,
  mockedSession,
} from '@/tests/utils/models/user'
import * as organizationUtils from '@/utils/organization'
import * as studyUtils from '@/utils/study'
import {
  CourseSessionTraineeOrganizationStatus,
  CourseSessionType,
  Environment,
  Level,
  Role,
  StudyRole,
} from '@abc-transitionbascarbone/common/db/enums'
import { mockedUserId } from '@abc-transitionbascarbone/common/services/tests/models/user'
import { expect } from '@jest/globals'
import * as authModule from '../auth'
import * as userModule from '../serverFunctions/user'
import * as environmentAdvancedModule from './environmentAdvanced'
import * as organizationModule from './organization'
import {
  canAddContributorOnStudy,
  canAddRightOnStudy,
  canCreateAStudy,
  canCreateSpecificStudy,
  canDeleteStudy,
  canDuplicateStudy,
  canReadStudy,
  canReadStudyDetail,
  canSelectEmissionFactorVersions,
  canUpgradeSourceVersion,
  getEnvironmentsForDuplication,
  NEWGetAccountRoleOnStudy,
} from './study'

const getLegacyAccountRoleOnStudy =
  jest.requireActual<typeof import('@/utils/study')>('@/utils/study').getAccountRoleOnStudy

// TODO : remove these mocks. Should not be mocked but tests fail if not
jest.mock('uuid', () => ({ v4: jest.fn() }))

// mocked called function
jest.mock('@/db/account', () => ({ getAccountById: jest.fn() }))
jest.mock('@/db/courseSession', () => ({ isCourseProfessor: jest.fn() }))
jest.mock('@/db/organization', () => ({
  getOrganizationVersionsByOrganizationId: jest.fn(),
  getOrganizationVersionById: jest.fn(),
  getOrganizationVersionForRightsCheck: jest.fn(),
}))
jest.mock('@/db/study', () => ({ getStudyById: jest.fn() }))
jest.mock('@/db/user', () => ({ getUserByEmail: jest.fn() }))
jest.mock('@/utils/study', () => ({
  getAccountRoleOnStudy: jest.fn(),
  getDuplicableEnvironments: jest.fn(),
  hasEditionRights: jest.fn(),
  hasSufficientLevel: jest.fn(),
  getUserRoleOnPublicStudy: jest.fn(),
  isProfessorOnStudy: jest.fn(),
}))
jest.mock('@/utils/organization', () => ({
  canEditOrganizationVersion: jest.fn(),
  hasActiveLicence: jest.fn(),
  isAdminOnOrga: jest.fn(),
  isInOrgaOrParent: jest.fn(),
}))
jest.mock('./organization', () => ({ isInOrgaOrParentFromId: jest.fn() }))
jest.mock('./environmentAdvanced', () => ({ hasAccessToDuplicateStudy: jest.fn(), isTiltSimplified: jest.fn() }))
jest.mock('../auth', () => ({ dbActualizedAuth: jest.fn() }))
jest.mock('../serverFunctions/user', () => ({ getUserActiveAccounts: jest.fn() }))

// TODO : remove these mocks. Should not be mocked but tests fail if not
jest.mock('../file', () => ({ download: jest.fn() }))
jest.mock('../serverFunctions/emissionFactor', () => ({ getEmissionFactorsByIds: jest.fn() }))
jest.mock('next-intl/server', () => ({ getTranslations: jest.fn(() => (key: string) => key) }))

const mockedStudyId = 'mocked-study-id'

const mockDBActualizedAuth = authModule.dbActualizedAuth as jest.Mock
const mockGetUserActiveAccounts = userModule.getUserActiveAccounts as jest.Mock
const mockGetStudyById = dbStudyModule.getStudyById as jest.Mock
const mockGetAccountRoleOnStudy = studyUtils.getAccountRoleOnStudy as jest.Mock
const mockGetDuplicableEnvironments = studyUtils.getDuplicableEnvironments as jest.Mock
const mockHasSufficientLevel = studyUtils.hasSufficientLevel as jest.Mock
const mockCanEditOrganizationVersion = organizationUtils.canEditOrganizationVersion as jest.Mock
const mockHasActiveLicence = organizationUtils.hasActiveLicence as jest.Mock
const mockIsAdminOnOrga = organizationUtils.isAdminOnOrga as jest.Mock
const mockIsInOrgaOrParentFromId = organizationModule.isInOrgaOrParentFromId as jest.Mock
const mockHasAccessToDuplicateStudy = environmentAdvancedModule.hasAccessToDuplicateStudy as jest.Mock
const mockGetAccountById = dbAccountModule.getAccountById as jest.Mock
const mockGetOrganizationVersionsByOrganizationId =
  dbOrganizationModule.getOrganizationVersionsByOrganizationId as jest.Mock
const mockGetOrganizationVersionById = dbOrganizationModule.getOrganizationVersionById as jest.Mock
const mockGetOrganizationVersionForRightsCheck = dbOrganizationModule.getOrganizationVersionForRightsCheck as jest.Mock
const mockIsTiltSimplified = environmentAdvancedModule.isTiltSimplified as jest.Mock
const mockIsInOrgaOrParent = organizationUtils.isInOrgaOrParent as jest.Mock
const mockGetUserRoleOnPublicStudy = studyUtils.getUserRoleOnPublicStudy as jest.Mock
const mockIsProfessorOnStudy = jest.mocked(studyUtils.isProfessorOnStudy)

const advancedStudy = getMockedStudyCreateInput({ level: Level.Advanced })
const standardStudy = getMockedStudyCreateInput({ level: Level.Standard })
const initialStudy = getMockedStudyCreateInput({ level: Level.Initial })

describe.each([Environment.COURSE_BC, Environment.COURSE_TILT])('study creation access in %s', (environment) => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockHasActiveLicence.mockImplementation(
      jest.requireActual<typeof import('@/utils/organization')>('@/utils/organization').hasActiveLicence,
    )
  })

  afterEach(() => {
    mockHasActiveLicence.mockReset()
  })

  it.each([
    [CourseSessionTraineeOrganizationStatus.ACTIVE, true],
    [CourseSessionTraineeOrganizationStatus.INACTIVE, false],
  ])('allows trainee status %s: %s', async (courseStatus, allowed) => {
    mockGetAccountById.mockResolvedValue({
      ...getMockedDbAccount({ environment }),
      organizationVersion: {
        environment,
        activatedLicence: [],
        parent: null,
        traineeCourseSessions: [{ courseStatus }],
        professorCourseSessions: [],
      },
    })

    await expect(canCreateAStudy({ ...mockedSession, environment })).resolves.toBe(allowed)
  })

  it.each([false, true])('preserves professor access through parent: %s', async (throughParent) => {
    const professorOrganization = {
      environment,
      activatedLicence: [],
      traineeCourseSessions: [],
      professorCourseSessions: [{ id: 'course-session' }],
    }
    mockGetAccountById.mockResolvedValue({
      ...getMockedDbAccount({ environment }),
      organizationVersion: throughParent
        ? { ...professorOrganization, professorCourseSessions: [], parent: professorOrganization }
        : { ...professorOrganization, parent: null },
    })

    await expect(canCreateAStudy({ ...mockedSession, environment })).resolves.toBe(true)
  })
})

describe('emission factor version selection', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it.each([Environment.BC, Environment.TILT, Environment.COURSE_BC, Environment.COURSE_TILT])(
    'allows a super admin in %s',
    async (environment) => {
      expect(await canSelectEmissionFactorVersions(mockedOrganizationVersionId, environment, Role.SUPER_ADMIN)).toBe(
        true,
      )
    },
  )

  it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
    'allows a professor and rejects a trainee in %s',
    async (environment) => {
      jest.mocked(dbCourseSessionModule.isCourseProfessor).mockResolvedValueOnce(true).mockResolvedValueOnce(false)

      expect(await canSelectEmissionFactorVersions(mockedOrganizationVersionId, environment, Role.DEFAULT)).toBe(true)
      expect(await canSelectEmissionFactorVersions(mockedOrganizationVersionId, environment, Role.DEFAULT)).toBe(false)
    },
  )

  it.each([Environment.CUT, Environment.CLICKSON, Environment.MIP])(
    'denies a super admin in %s',
    async (environment) => {
      expect(await canSelectEmissionFactorVersions(mockedOrganizationVersionId, environment, Role.SUPER_ADMIN)).toBe(
        false,
      )
    },
  )

  it('does not allow other users', async () => {
    expect(await canSelectEmissionFactorVersions(mockedOrganizationVersionId, Environment.BC, Role.DEFAULT)).toBe(false)
  })

  it('requires an organization even for a super admin', async () => {
    expect(await canSelectEmissionFactorVersions(null, Environment.COURSE_BC, Role.SUPER_ADMIN)).toBe(false)
  })
})

describe('professor study access', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockIsProfessorOnStudy.mockReturnValue(true)
    mockIsAdminOnOrga.mockReturnValue(false)
    mockIsInOrgaOrParent.mockReturnValue(false)
    mockGetStudyById.mockResolvedValue(getMockedFullStudy())
  })

  afterEach(() => {
    mockIsProfessorOnStudy.mockReturnValue(false)
    mockIsTiltSimplified.mockReturnValue(false)
  })

  it('allows reading study details without an explicit invitation if user is professor', async () => {
    expect(await canReadStudy(mockedSession, 'study')).toBe(true)
    expect(await canReadStudyDetail(mockedSession, getMockedFullStudy())).toBe(true)
  })

  it('for simplified studies grand access as validator for tilt users of the orga', () => {
    mockIsTiltSimplified.mockReturnValue(true)
    expect(NEWGetAccountRoleOnStudy(mockedSession, getMockedMinimalStudy({ allowedUsers: [] }))).toBe(
      StudyRole.Validator,
    )
  })
})

describe('study role parity', () => {
  const getParityStudy = (overrides: Parameters<typeof getMockedMinimalStudy>[0] = {}) =>
    getMockedMinimalStudy({
      allowedUsers: [],
      isPublic: false,
      simplified: false,
      level: Level.Initial,
      organizationVersion: {
        id: 'study-orga',
        parentId: null,
        environment: Environment.BC,
        activatedLicence: [new Date().getFullYear()],
        parent: null,
      },
      ...overrides,
    })

  const expectMatchingRoles = (
    user: Parameters<typeof NEWGetAccountRoleOnStudy>[0],
    study: Parameters<typeof NEWGetAccountRoleOnStudy>[1],
    expectedRole: StudyRole | null,
  ) => {
    const legacyRole = getLegacyAccountRoleOnStudy(user, study)
    const newRole = NEWGetAccountRoleOnStudy(user, study)

    expect(legacyRole).toBe(expectedRole)
    expect(newRole).toBe(legacyRole)
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockIsAdminOnOrga.mockReturnValue(false)
    mockIsTiltSimplified.mockReturnValue(false)
    mockIsInOrgaOrParent.mockReturnValue(false)
    mockIsProfessorOnStudy.mockReturnValue(false)
    mockHasSufficientLevel.mockReturnValue(true)
    mockHasActiveLicence.mockReturnValue(true)
  })

  afterEach(() => {
    mockIsProfessorOnStudy.mockReturnValue(false)
  })

  it('returns no role to an unassigned user on a private study', () => {
    const user = getMockedDbActualizedAuth(
      {},
      { accountId: 'other-account', organizationVersionId: 'other-orga', role: Role.COLLABORATOR },
    ).user

    expectMatchingRoles(user, getParityStudy(), null)
  })

  it.each(Object.values(StudyRole))('matches an explicit %s right', (role) => {
    const user = getMockedDbActualizedAuth(
      {},
      { accountId: 'allowed-account', organizationVersionId: 'other-orga', role: Role.COLLABORATOR },
    ).user
    const study = getParityStudy({
      allowedUsers: [
        getMockedAllowedUser({
          role,
          account: { id: 'allowed-account', user: { level: Level.Initial } },
        }),
      ],
    })

    expectMatchingRoles(user, study, role)
  })

  it('matches Editor for an organization member on a simplified TILT study', () => {
    const user = getMockedDbActualizedAuth(
      {},
      { accountId: 'member-account', organizationVersionId: 'study-orga', environment: Environment.TILT },
    ).user
    const study = getParityStudy({
      simplified: true,
      organizationVersion: { environment: Environment.TILT },
    })
    mockIsTiltSimplified.mockReturnValue(true)
    mockIsInOrgaOrParent.mockReturnValue(true)

    expectMatchingRoles(user, study, StudyRole.Editor)
  })

  it('matches Validator for an organization admin', () => {
    const user = getMockedDbActualizedAuth({}, { organizationVersionId: 'study-orga', role: Role.ADMIN }).user
    mockIsAdminOnOrga.mockReturnValue(true)

    expectMatchingRoles(user, getParityStudy(), StudyRole.Validator)
  })

  it('matches the public-study role for an organization member', () => {
    const user = getMockedDbActualizedAuth(
      {},
      {
        organizationVersionId: 'study-orga',
        role: Role.COLLABORATOR,
      },
    ).user
    const study = getParityStudy({ isPublic: true })
    mockIsInOrgaOrParent.mockReturnValue(true)
    mockGetUserRoleOnPublicStudy.mockReturnValue(StudyRole.Editor)

    expectMatchingRoles(user, study, StudyRole.Editor)
  })

  it('matches Validator for a professor in the study course session', () => {
    const user = getMockedDbActualizedAuth(
      {},
      {
        environment: Environment.COURSE_BC,
        organizationVersionId: 'professor-orga',
        role: Role.COLLABORATOR,
      },
    ).user
    const study = getParityStudy({
      courseSessionType: CourseSessionType.INITIAL,
      createdBy: {
        environment: Environment.COURSE_BC,
        organizationVersion: {
          traineeCourseSessions: [
            {
              courseSession: {
                type: CourseSessionType.INITIAL,
                environment: Environment.COURSE_BC,
                professorOrganizationVersionId: 'professor-orga',
              },
            },
          ],
        },
      },
      organizationVersion: { environment: Environment.COURSE_BC },
    })
    mockIsProfessorOnStudy.mockReturnValue(true)

    expectMatchingRoles(user, study, StudyRole.Validator)
  })
})

describe('course study invitations', () => {
  it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
    'preserves contributor and study-role invitations in %s',
    (environment) => {
      const user = { ...mockedSession, environment, role: Role.ADMIN }
      const study = getMockedFullStudy()
      mockIsAdminOnOrga.mockReturnValue(true)
      mockHasSufficientLevel.mockReturnValue(true)
      mockHasActiveLicence.mockReturnValue(true)

      expect(canAddContributorOnStudy(user, study)).toBe(true)
      for (const role of Object.values(StudyRole)) {
        expect(canAddRightOnStudy(user, study, getMockedDbUser({ id: 'other-user' }), role)).toBe(true)
      }
    },
  )
})

describe('canUpgradeSourceVersion', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGetOrganizationVersionForRightsCheck.mockResolvedValue({ id: mockedOrganizationVersionId })
    mockHasActiveLicence.mockReturnValue(true)
    mockIsAdminOnOrga.mockReturnValue(true)
  })

  it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
    'denies students and allows professors with study edition rights in %s',
    async (environment) => {
      const user = { ...mockedSession, environment, role: Role.ADMIN }
      const study = getMockedFullStudy()
      jest.mocked(dbCourseSessionModule.isCourseProfessor).mockResolvedValue(false)

      expect(await canUpgradeSourceVersion(user, study)).toBe(false)

      jest.mocked(dbCourseSessionModule.isCourseProfessor).mockResolvedValue(true)
      expect(await canUpgradeSourceVersion(user, study)).toBe(true)
      expect(dbCourseSessionModule.isCourseProfessor).toHaveBeenCalledWith(
        user.organizationVersionId,
        environment,
        undefined,
      )

      mockHasActiveLicence.mockReturnValue(false)
      expect(await canUpgradeSourceVersion(user, study)).toBe(false)
    },
  )

  it('preserves super-admin access in course environments', async () => {
    const user = { ...mockedSession, environment: Environment.COURSE_BC, role: Role.SUPER_ADMIN }
    expect(await canUpgradeSourceVersion(user, getMockedFullStudy())).toBe(true)
    expect(dbCourseSessionModule.isCourseProfessor).not.toHaveBeenCalled()
  })

  it.each([Environment.BC, Environment.TILT])('preserves edition rights in %s', async (environment) => {
    expect(await canUpgradeSourceVersion({ ...mockedSession, environment }, getMockedFullStudy())).toBe(true)
    expect(dbCourseSessionModule.isCourseProfessor).not.toHaveBeenCalled()
  })
})

const mockedStudyToDelete = {
  id: mockedStudyId,
  organizationVersionId: mockedOrganizationVersionId,
  createdById: mockedAccountId,
  parentId: null,
  allowedUsers: [
    { account: { id: 'mocked-validator-id' }, role: 'Validator' },
    { account: { id: 'mocked-editor-id' }, role: 'Editor' },
    { account: { id: 'mocked-reader-id' }, role: 'Reader' },
  ],
  organization: { id: mockedOrganizationVersionId },
}

const getStudyWithPublicStatus = (isPublic: boolean) => ({ ...mockedStudyToDelete, isPublic })

describe('Study permissions service', () => {
  describe('canCreateSpecificStudy', () => {
    beforeEach(() => {
      jest.clearAllMocks()
      mockIsInOrgaOrParentFromId.mockResolvedValue(true)
      mockGetOrganizationVersionForRightsCheck.mockResolvedValue({ id: mockedOrganizationVersionId })
    })

    describe('"Advanced" level user', () => {
      beforeEach(() => {
        mockGetAccountById.mockResolvedValue(getMockedDbAccount({}, { level: Level.Advanced }))
        mockGetOrganizationVersionById.mockResolvedValue({})
        mockHasActiveLicence.mockReturnValue(true)
        mockHasSufficientLevel.mockReturnValue(true)
      })

      it('User should be able to create an "Advanced" study', async () => {
        const result = await canCreateSpecificStudy(mockedSession, advancedStudy, mockedOrganizationVersionId)
        expect(result).toBe(true)
      })

      it('denies a BC DEFAULT account despite sufficient level, active licence and organization membership', async () => {
        mockGetAccountById.mockResolvedValue(
          getMockedDbAccount({ environment: Environment.BC, role: Role.DEFAULT }, { level: Level.Advanced }),
        )

        const result = await canCreateSpecificStudy(
          { ...mockedSession, environment: Environment.BC, role: Role.DEFAULT, level: Level.Advanced },
          advancedStudy,
          mockedOrganizationVersionId,
        )

        expect(result).toBe(false)
      })

      it('User should be able to create a "Standard" study', async () => {
        const result = await canCreateSpecificStudy(mockedSession, standardStudy, mockedOrganizationVersionId)
        expect(result).toBe(true)
      })

      it('User should be able to create an "Initial" study', async () => {
        const result = await canCreateSpecificStudy(mockedSession, initialStudy, mockedOrganizationVersionId)
        expect(result).toBe(true)
      })
    })

    describe('"Standard" level user', () => {
      beforeEach(() => {
        mockGetAccountById.mockResolvedValue(getMockedDbAccount({}, { level: Level.Standard }))
      })

      it('User should not be able to create an "Advanced" study', async () => {
        mockHasSufficientLevel.mockReturnValue(false)
        const result = await canCreateSpecificStudy(mockedSession, advancedStudy, mockedOrganizationVersionId)
        expect(result).toBe(false)
      })

      it('User should be able to create a "Standard" study', async () => {
        mockHasSufficientLevel.mockReturnValue(true)
        const result = await canCreateSpecificStudy(mockedSession, standardStudy, mockedOrganizationVersionId)
        expect(result).toBe(true)
      })

      it('User should be able to create an "Initial" study', async () => {
        mockHasSufficientLevel.mockReturnValue(true)
        const result = await canCreateSpecificStudy(mockedSession, initialStudy, mockedOrganizationVersionId)
        expect(result).toBe(true)
      })
    })

    describe('"Initial" level user', () => {
      beforeEach(() => {
        mockGetAccountById.mockResolvedValue(getMockedDbAccount({}, { level: Level.Initial }))
      })

      it('User should not be able to create an "Advanced" study', async () => {
        mockHasSufficientLevel.mockReturnValue(false)
        const result = await canCreateSpecificStudy(mockedSession, advancedStudy, mockedOrganizationVersionId)
        expect(result).toBe(false)
      })

      it('User should not be able to create a "Standard" study', async () => {
        mockHasSufficientLevel.mockReturnValue(false)
        const result = await canCreateSpecificStudy(mockedSession, standardStudy, mockedOrganizationVersionId)
        expect(result).toBe(false)
      })

      it('User should be able to create an "Initial" study', async () => {
        mockHasSufficientLevel.mockReturnValue(true)
        const result = await canCreateSpecificStudy(mockedSession, initialStudy, mockedOrganizationVersionId)
        expect(result).toBe(true)
      })
    })
  })

  describe('canDeleteStudy', () => {
    beforeEach(() => {
      jest.clearAllMocks()
    })

    it('Creator can delete its study', async () => {
      mockGetStudyById.mockResolvedValue(mockedStudyToDelete)
      mockDBActualizedAuth.mockResolvedValue({
        user: { id: mockedUserId, accountId: mockedAccountId, organizationVersionId: mockedOrganizationVersionId },
      })
      const result = await canDeleteStudy(mockedStudyId)
      expect(result).toBe(true)
    })

    it('Validator can delete study', async () => {
      mockGetStudyById.mockResolvedValue(mockedStudyToDelete)
      mockDBActualizedAuth.mockResolvedValue({
        user: {
          accountId: 'mocked-random-account-id',
          id: 'mocked-random-user-id',
          organizationVersionId: mockedOrganizationVersionId,
          email: 'mocked-validator-email',
        },
      })
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Validator)
      const result = await canDeleteStudy(mockedStudyId)
      expect(result).toBe(true)
    })

    it('Editor cannot delete study', async () => {
      mockGetStudyById.mockResolvedValue(mockedStudyToDelete)
      mockDBActualizedAuth.mockResolvedValue({
        user: {
          accountId: 'mocked-random-acount-id',
          id: 'mocked-random-user-id',
          organizationVersionId: mockedOrganizationVersionId,
          email: 'mocked-editor-email',
        },
      })
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Editor)
      const result = await canDeleteStudy(mockedStudyId)
      expect(result).toBe(false)
    })

    it('Reader cannot delete study', async () => {
      mockGetStudyById.mockResolvedValue(mockedStudyToDelete)
      mockDBActualizedAuth.mockResolvedValue({
        user: {
          accountId: 'mocked-random-account-id',
          id: 'mocked-random-user-id',
          organizationVersionId: mockedOrganizationVersionId,
          email: 'mocked-editor-reader',
        },
      })
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Reader)
      const result = await canDeleteStudy(mockedStudyId)
      expect(result).toBe(false)
    })

    it('Organization Admin can delete public study', async () => {
      mockGetStudyById.mockResolvedValue(getStudyWithPublicStatus(true))
      mockDBActualizedAuth.mockResolvedValue({
        user: {
          accountId: 'mocked-account-admin-id',
          id: 'mocked-user-admin-id',
          organizationVersionId: mockedOrganizationVersionId,
          role: Role.ADMIN,
        },
      })
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Validator)
      const result = await canDeleteStudy(mockedStudyId)
      expect(result).toBe(true)
    })

    it('Organization Super-Admin can delete public study', async () => {
      mockGetStudyById.mockResolvedValue(getStudyWithPublicStatus(true))
      mockDBActualizedAuth.mockResolvedValue({
        user: {
          accountId: 'mocked-account-super-admin-id',
          id: 'mocked-user-super-admin-id',
          organizationVersionId: mockedOrganizationVersionId,
          role: Role.SUPER_ADMIN,
        },
      })
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Validator)
      const result = await canDeleteStudy(mockedStudyId)
      expect(result).toBe(true)
    })

    it('Organization gestionnaire cannot delete public study', async () => {
      mockGetStudyById.mockResolvedValue(getStudyWithPublicStatus(true))
      mockDBActualizedAuth.mockResolvedValue({
        user: {
          accountId: 'mocked-gestionnaire-user-id',
          id: 'mocked-gestionnaire-user-id',
          organizationVersionId: mockedOrganizationVersionId,
          role: 'GESTIONNAIRE',
        },
      })
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Reader)
      const result = await canDeleteStudy(mockedStudyId)
      expect(result).toBe(false)
    })

    it('Organization default cannot delete public study', async () => {
      mockGetStudyById.mockResolvedValue(getStudyWithPublicStatus(true))
      mockDBActualizedAuth.mockResolvedValue({
        user: {
          accountId: 'mocked-default-account-id',
          id: 'mocked-default-user-id',
          organizationVersionId: mockedOrganizationVersionId,
          role: 'COLLABORATOR',
        },
      })
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Reader)
      const result = await canDeleteStudy(mockedStudyId)
      expect(result).toBe(false)
    })

    it('Organization Admin can delete private study', async () => {
      mockGetStudyById.mockResolvedValue(getStudyWithPublicStatus(false))
      mockDBActualizedAuth.mockResolvedValue({
        user: {
          accountId: 'mocked-account-admin-id',
          id: 'mocked-user-admin-id',
          organizationVersionId: mockedOrganizationVersionId,
          role: Role.ADMIN,
        },
      })
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Validator)
      const result = await canDeleteStudy(mockedStudyId)
      expect(result).toBe(true)
    })

    it('Organization Super-Admin can delete private study', async () => {
      mockGetStudyById.mockResolvedValue(getStudyWithPublicStatus(false))
      mockDBActualizedAuth.mockResolvedValue({
        user: {
          accountId: 'mocked-account-super-admin-id',
          id: 'mocked-user-super-admin-id',
          organizationVersionId: mockedOrganizationVersionId,
          role: Role.SUPER_ADMIN,
        },
      })
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Validator)
      const result = await canDeleteStudy(mockedStudyId)
      expect(result).toBe(true)
    })

    it('Other organization user cannot delete public study', async () => {
      mockGetStudyById.mockResolvedValue(getStudyWithPublicStatus(true))
      mockDBActualizedAuth.mockResolvedValue({
        user: {
          accountId: 'mocked-other-organization-account-id',
          id: 'mocked-other-organization-super-admin-user-id',
          organizationVersionId: 'mocked-other-organization-id',
          role: Role.SUPER_ADMIN,
        },
      })
      mockGetAccountRoleOnStudy.mockReturnValue(null)
      const result = await canDeleteStudy(mockedStudyId)
      expect(result).toBe(false)
    })

    it('Other organization user cannot delete private study', async () => {
      mockGetStudyById.mockResolvedValue(getStudyWithPublicStatus(false))
      mockDBActualizedAuth.mockResolvedValue({
        user: {
          accountId: 'mocked-other-organization-account-id',
          id: 'mocked-other-organization-super-admin-user-id',
          organizationVersionId: 'mocked-other-organization-id',
          role: Role.SUPER_ADMIN,
        },
      })
      mockGetAccountRoleOnStudy.mockReturnValue(null)
      const result = await canDeleteStudy(mockedStudyId)
      expect(result).toBe(false)
    })
  })

  describe('canDuplicateStudy', () => {
    beforeEach(() => {
      jest.clearAllMocks()
    })

    it('Should return false if environment is not authorized', async () => {
      mockDBActualizedAuth.mockResolvedValue(getMockedDbAccount())
      mockHasAccessToDuplicateStudy.mockReturnValue(false)
      const res = await canDuplicateStudy(mockedStudyId)
      expect(res).toBe(false)
      expect(mockHasAccessToDuplicateStudy).toHaveBeenCalledTimes(1)
      expect(mockGetStudyById).toHaveBeenCalledTimes(1)
      expect(mockCanEditOrganizationVersion).toHaveBeenCalledTimes(0)
      expect(mockGetAccountRoleOnStudy).toHaveBeenCalledTimes(0)
    })

    it('Should return false if study is not found', async () => {
      mockDBActualizedAuth.mockResolvedValue(getMockedDbAccount())
      mockHasAccessToDuplicateStudy.mockReturnValue(true)
      mockGetStudyById.mockResolvedValue(null)
      const res = await canDuplicateStudy(mockedStudyId)
      expect(res).toBe(false)
      expect(mockHasAccessToDuplicateStudy).toHaveBeenCalledTimes(0)
      expect(mockGetStudyById).toHaveBeenCalledTimes(1)
      expect(mockCanEditOrganizationVersion).toHaveBeenCalledTimes(0)
      expect(mockGetAccountRoleOnStudy).toHaveBeenCalledTimes(0)
    })

    it('Should return false if can not edit organization version', async () => {
      mockDBActualizedAuth.mockResolvedValue(getMockedDbAccount())
      mockHasAccessToDuplicateStudy.mockReturnValue(true)
      mockGetStudyById.mockResolvedValue(getMockedFullStudy())
      mockCanEditOrganizationVersion.mockReturnValue(false)
      const res = await canDuplicateStudy(mockedStudyId)
      expect(res).toBe(false)
      expect(mockHasAccessToDuplicateStudy).toHaveBeenCalledTimes(1)
      expect(mockGetStudyById).toHaveBeenCalledTimes(1)
      expect(mockCanEditOrganizationVersion).toHaveBeenCalledTimes(1)
      expect(mockGetAccountRoleOnStudy).toHaveBeenCalledTimes(0)
    })

    it('Should return false if user role is Reader', async () => {
      mockDBActualizedAuth.mockResolvedValue(getMockedDbAccount())
      mockHasAccessToDuplicateStudy.mockReturnValue(true)
      mockGetStudyById.mockResolvedValue(getMockedFullStudy())
      mockCanEditOrganizationVersion.mockReturnValue(true)
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Reader)
      const res = await canDuplicateStudy(mockedStudyId)
      expect(res).toBe(false)
      expect(mockHasAccessToDuplicateStudy).toHaveBeenCalledTimes(1)
      expect(mockGetStudyById).toHaveBeenCalledTimes(1)
      expect(mockCanEditOrganizationVersion).toHaveBeenCalledTimes(1)
      expect(mockGetAccountRoleOnStudy).toHaveBeenCalledTimes(1)
    })

    it('Should return false if user role is Editor', async () => {
      mockDBActualizedAuth.mockResolvedValue(getMockedDbAccount())
      mockHasAccessToDuplicateStudy.mockReturnValue(true)
      mockGetStudyById.mockResolvedValue(getMockedFullStudy())
      mockCanEditOrganizationVersion.mockReturnValue(true)
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Editor)
      const res = await canDuplicateStudy(mockedStudyId)
      expect(res).toBe(false)
      expect(mockHasAccessToDuplicateStudy).toHaveBeenCalledTimes(1)
      expect(mockGetStudyById).toHaveBeenCalledTimes(1)
      expect(mockCanEditOrganizationVersion).toHaveBeenCalledTimes(1)
      expect(mockGetAccountRoleOnStudy).toHaveBeenCalledTimes(1)
    })

    it('Should return true if user has all rights', async () => {
      mockDBActualizedAuth.mockResolvedValue(getMockedDbAccount())
      mockHasAccessToDuplicateStudy.mockReturnValue(true)
      mockGetStudyById.mockResolvedValue(getMockedFullStudy())
      mockCanEditOrganizationVersion.mockReturnValue(true)
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Validator)
      const res = await canDuplicateStudy(mockedStudyId)
      expect(res).toBe(true)
      expect(mockHasAccessToDuplicateStudy).toHaveBeenCalledTimes(1)
      expect(mockGetStudyById).toHaveBeenCalledTimes(1)
      expect(mockCanEditOrganizationVersion).toHaveBeenCalledTimes(1)
      expect(mockGetAccountRoleOnStudy).toHaveBeenCalledTimes(1)
    })
  })

  describe('getEnvironmentsForDuplication', () => {
    beforeEach(() => {
      jest.clearAllMocks()
    })

    it('Should return an empty array if cannot duplicate study', async () => {
      mockDBActualizedAuth.mockResolvedValue(getMockedDbAccount())
      mockHasAccessToDuplicateStudy.mockReturnValue(false)
      const res = await getEnvironmentsForDuplication(mockedStudyId)
      expect(res).toHaveLength(0)
      expect(mockGetStudyById).toHaveBeenCalledTimes(1)
      expect(mockGetUserActiveAccounts).toHaveBeenCalledTimes(0)
      expect(mockGetOrganizationVersionsByOrganizationId).toHaveBeenCalledTimes(0)
    })

    it('Should return an empty array if study is not found', async () => {
      mockDBActualizedAuth.mockResolvedValue(getMockedDbAccount())
      mockHasAccessToDuplicateStudy.mockReturnValue(true)
      mockGetStudyById.mockResolvedValue(null)
      const res = await getEnvironmentsForDuplication(mockedStudyId)
      expect(res).toHaveLength(0)
      expect(mockGetStudyById).toHaveBeenCalledTimes(1)
      expect(mockGetUserActiveAccounts).toHaveBeenCalledTimes(0)
      expect(mockGetOrganizationVersionsByOrganizationId).toHaveBeenCalledTimes(0)
    })

    it('Should return an empty array if study organization and user organization does not match', async () => {
      // canDuplicateStudy response to true
      mockDBActualizedAuth.mockResolvedValue(
        getMockedDbActualizedAuth({}, { organizationVersionId: 'mocked-organization-id' }),
      )
      mockHasAccessToDuplicateStudy.mockReturnValue(true)
      mockCanEditOrganizationVersion.mockReturnValue(true)
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Validator)
      // function mocks
      mockGetStudyById.mockResolvedValue(getMockedFullStudy({ organizationVersionId: 'mocked-study-organization-id' }))
      mockGetUserActiveAccounts.mockResolvedValue({ success: true, data: ['mocked-data', 'mocked-data-2'] })
      const res = await getEnvironmentsForDuplication(mockedStudyId)
      expect(res).toHaveLength(0)
      expect(mockGetStudyById).toHaveBeenCalledTimes(2)
      expect(mockGetUserActiveAccounts).toHaveBeenCalledTimes(1)
      expect(mockGetOrganizationVersionsByOrganizationId).toHaveBeenCalledTimes(0)
    })

    it('Should return an empty array if user has no account', async () => {
      // canDuplicateStudy response to true
      mockDBActualizedAuth.mockResolvedValue(
        getMockedDbActualizedAuth({}, { organizationVersionId: 'mocked-study-organization-id' }),
      )
      mockHasAccessToDuplicateStudy.mockReturnValue(true)
      mockCanEditOrganizationVersion.mockReturnValue(true)
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Validator)
      // function mocks
      mockGetStudyById.mockResolvedValue(getMockedFullStudy({ organizationVersionId: 'mocked-study-organization-id' }))
      mockGetUserActiveAccounts.mockResolvedValue({ success: true, data: [] })
      const res = await getEnvironmentsForDuplication(mockedStudyId)
      expect(res).toHaveLength(0)
      expect(mockGetStudyById).toHaveBeenCalledTimes(2)
      expect(mockGetUserActiveAccounts).toHaveBeenCalledTimes(1)
      expect(mockGetOrganizationVersionsByOrganizationId).toHaveBeenCalledTimes(0)
    })

    it('Should return an empty array if no duplicable environment is detected', async () => {
      // canDuplicateStudy response to true
      mockDBActualizedAuth.mockResolvedValue(
        getMockedDbActualizedAuth({}, { organizationVersionId: 'mocked-study-organization-id' }),
      )
      mockHasAccessToDuplicateStudy.mockReturnValue(true)
      mockCanEditOrganizationVersion.mockReturnValue(true)
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Validator)
      // function mocks
      mockGetStudyById.mockResolvedValue(getMockedFullStudy({ organizationVersionId: 'mocked-study-organization-id' }))
      mockGetUserActiveAccounts.mockResolvedValue({
        success: true,
        data: [
          { environment: Environment.BC, organizationVersionId: 'mocked-study-organization-id' },
          { environment: Environment.TILT, organizationVersionId: 'mocked-study-organization-id' },
        ],
      })
      mockGetOrganizationVersionsByOrganizationId.mockResolvedValue([{ id: 'mocked-organization-id-1' }])
      mockGetDuplicableEnvironments.mockReturnValue([])
      mockHasSufficientLevel.mockReturnValue(true)
      const res = await getEnvironmentsForDuplication(mockedStudyId)
      expect(res).toHaveLength(0)
      expect(mockGetStudyById).toHaveBeenCalledTimes(2)
      expect(mockGetUserActiveAccounts).toHaveBeenCalledTimes(1)
      expect(mockGetOrganizationVersionsByOrganizationId).toHaveBeenCalledTimes(1)
      expect(mockGetDuplicableEnvironments).toHaveBeenCalledTimes(1)
    })

    it('Should return an empty array if organization versions does not match the user version', async () => {
      // canDuplicateStudy response to true
      mockDBActualizedAuth.mockResolvedValue(
        getMockedDbActualizedAuth({}, { organizationVersionId: 'mocked-study-organization-id' }),
      )
      mockHasAccessToDuplicateStudy.mockReturnValue(true)
      mockCanEditOrganizationVersion.mockReturnValue(true)
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Validator)
      // function mocks
      mockGetStudyById.mockResolvedValue(getMockedFullStudy({ organizationVersionId: 'mocked-study-organization-id' }))
      mockGetUserActiveAccounts.mockResolvedValue({
        success: true,
        data: [
          { environment: Environment.BC, organizationVersionId: 'mocked-study-organization-id' },
          { environment: Environment.TILT, organizationVersionId: 'mocked-organization-id' },
        ],
      })
      mockGetOrganizationVersionsByOrganizationId.mockResolvedValue([
        { id: 'mocked-study-organization-id' },
        { id: 'mocked-study-organization-id-2' },
      ])
      mockGetDuplicableEnvironments.mockReturnValue([Environment.TILT])
      mockHasSufficientLevel.mockReturnValue(true)
      const res = await getEnvironmentsForDuplication(mockedStudyId)
      expect(res).toHaveLength(0)
      expect(mockGetStudyById).toHaveBeenCalledTimes(2)
      expect(mockGetUserActiveAccounts).toHaveBeenCalledTimes(1)
      expect(mockGetOrganizationVersionsByOrganizationId).toHaveBeenCalledTimes(1)
      expect(mockGetDuplicableEnvironments).toHaveBeenCalledTimes(1)
    })

    it('Should not return an empty array if organization versions matches the user version', async () => {
      // canDuplicateStudy response to true
      mockDBActualizedAuth.mockResolvedValue(
        getMockedDbActualizedAuth({}, { organizationVersionId: 'mocked-study-organization-id' }),
      )
      mockHasAccessToDuplicateStudy.mockReturnValue(true)
      mockCanEditOrganizationVersion.mockReturnValue(true)
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Validator)
      // function mocks
      mockGetStudyById.mockResolvedValue(getMockedFullStudy({ organizationVersionId: 'mocked-study-organization-id' }))
      mockGetUserActiveAccounts.mockResolvedValue({
        success: true,
        data: [
          { environment: Environment.BC, organizationVersionId: 'mocked-study-organization-id' },
          { environment: Environment.TILT, organizationVersionId: 'mocked-study-organization-id-2' },
        ],
      })
      mockGetOrganizationVersionsByOrganizationId.mockResolvedValue([
        { id: 'mocked-study-organization-id' },
        { id: 'mocked-study-organization-id-2' },
      ])
      mockGetDuplicableEnvironments.mockReturnValue([Environment.TILT])
      mockHasSufficientLevel.mockReturnValue(true)
      const res = await getEnvironmentsForDuplication(mockedStudyId)
      expect(res).toHaveLength(1)
      expect(res[0]).toBe(Environment.TILT)
      expect(mockGetStudyById).toHaveBeenCalledTimes(2)
      expect(mockGetUserActiveAccounts).toHaveBeenCalledTimes(1)
      expect(mockGetOrganizationVersionsByOrganizationId).toHaveBeenCalledTimes(1)
      expect(mockGetDuplicableEnvironments).toHaveBeenCalledTimes(1)
    })
  })

  describe('NEWGetAccountRoleOnStudy', () => {
    beforeEach(() => {
      mockIsAdminOnOrga.mockReset()
      mockIsTiltSimplified.mockReset()
      mockIsInOrgaOrParent.mockReset()
      mockGetUserRoleOnPublicStudy.mockReset()
      mockHasSufficientLevel.mockReturnValue(true)
    })

    it('TILT SIMPLIFIED should return editor if user is admin on study orga', () => {
      const minimalStudy = getMockedMinimalStudy({
        simplified: true,
        organizationVersion: { id: 'orga', environment: Environment.TILT },
      })
      const user = getMockedDbActualizedAuth({}, { organizationVersionId: 'orga', role: Role.ADMIN }).user
      mockIsAdminOnOrga.mockReturnValue(true)
      mockIsTiltSimplified.mockReturnValue(true)

      const result = NEWGetAccountRoleOnStudy(user, minimalStudy)

      expect(result).toBe(StudyRole.Editor)
    })

    it('TILT SIMPLIFIED should return editor if user is in allowedUser', () => {
      const minimalStudy = getMockedMinimalStudy({
        simplified: true,
        organizationVersion: { id: 'other-orga', environment: Environment.TILT },
        allowedUsers: [
          getMockedAllowedUser({
            account: { id: 'allowed-user@example.com', organizationVersion: { id: 'orga', activatedLicence: [] } },
          }),
        ],
      })
      const user = getMockedDbActualizedAuth(
        {},
        { organizationVersionId: 'orga', accountId: 'allowed-user@example.com' },
      ).user
      mockIsTiltSimplified.mockReturnValue(true)
      mockIsAdminOnOrga.mockReturnValue(false)

      const result = NEWGetAccountRoleOnStudy(user, minimalStudy)

      expect(result).toBe(StudyRole.Editor)
    })

    it('TILT SIMPLIFIED should return editor if user is in orga and study is public', () => {
      const minimalStudy = getMockedMinimalStudy({
        simplified: true,
        isPublic: true,
        organizationVersion: { id: 'orga', environment: Environment.TILT },
      })

      const user = getMockedDbActualizedAuth({}, { organizationVersionId: 'orga', role: Role.DEFAULT }).user
      mockIsAdminOnOrga.mockReturnValue(false)
      mockIsTiltSimplified.mockReturnValue(true)
      mockIsInOrgaOrParent.mockReturnValue(true)
      mockGetUserRoleOnPublicStudy.mockReturnValue(StudyRole.Editor)

      const result = NEWGetAccountRoleOnStudy(user, minimalStudy)

      expect(result).toBe(StudyRole.Editor)
    })

    it('TILT SIMPLIFIED should return null if user is not in orga and study is public', () => {
      const minimalStudy = getMockedMinimalStudy({
        simplified: true,
        isPublic: true,
        organizationVersion: { id: 'orga', environment: Environment.TILT },
      })

      const user = getMockedDbActualizedAuth({}, { organizationVersionId: 'orga', role: Role.DEFAULT }).user
      mockIsAdminOnOrga.mockReturnValue(false)
      mockIsTiltSimplified.mockReturnValue(true)
      mockIsInOrgaOrParent.mockReturnValue(false)

      const result = NEWGetAccountRoleOnStudy(user, minimalStudy)

      expect(result).toBe(null)
    })

    it('TILT SIMPLIFIED should return editor if user is in orga without a study right', () => {
      const minimalStudy = getMockedMinimalStudy({
        simplified: true,
        organizationVersion: { id: 'orga', environment: Environment.TILT },
      })

      const user = getMockedDbActualizedAuth({}, { organizationVersionId: 'orga', role: Role.DEFAULT }).user
      mockIsAdminOnOrga.mockReturnValue(false)
      mockIsTiltSimplified.mockReturnValue(true)
      mockIsInOrgaOrParent.mockReturnValue(true)

      const result = NEWGetAccountRoleOnStudy(user, minimalStudy)

      expect(result).toBe(StudyRole.Editor)
    })

    it('should return null if user is not in orga and study is not public', () => {
      const minimalStudy = getMockedMinimalStudy({
        organizationVersion: { id: 'orga', environment: Environment.BC },
      })

      const user = getMockedDbActualizedAuth({}, { organizationVersionId: 'not-orga', role: Role.ADMIN }).user
      mockIsAdminOnOrga.mockReturnValue(false)
      mockIsTiltSimplified.mockReturnValue(true)
      mockIsInOrgaOrParent.mockReturnValue(false)

      const result = NEWGetAccountRoleOnStudy(user, minimalStudy)

      expect(result).toBe(null)
    })

    it('should return validator if admin in orga', () => {
      const minimalStudy = getMockedMinimalStudy({
        organizationVersion: { id: 'orga', environment: Environment.BC },
      })

      const user = getMockedDbActualizedAuth({}, { organizationVersionId: 'orga', role: Role.ADMIN }).user
      mockIsAdminOnOrga.mockReturnValue(true)
      mockIsTiltSimplified.mockReturnValue(false)
      mockIsInOrgaOrParent.mockReturnValue(true)

      const result = NEWGetAccountRoleOnStudy(user, minimalStudy)

      expect(result).toBe(StudyRole.Validator)
    })

    it('should return reader if admin in orga but does not have the level', () => {
      const minimalStudy = getMockedMinimalStudy({
        level: Level.Advanced,
        organizationVersion: { id: 'orga', environment: Environment.BC },
      })

      const user = getMockedDbActualizedAuth(
        {},
        { organizationVersionId: 'orga', role: Role.ADMIN, level: Level.Initial },
      ).user
      mockIsAdminOnOrga.mockReturnValue(true)
      mockIsTiltSimplified.mockReturnValue(false)
      mockIsInOrgaOrParent.mockReturnValue(true)
      mockHasSufficientLevel.mockReturnValue(false)

      const result = NEWGetAccountRoleOnStudy(user, minimalStudy)

      expect(result).toBe(StudyRole.Reader)
    })

    it('should return editor if user is in allowedUser', () => {
      const minimalStudy = getMockedMinimalStudy({
        organizationVersion: { id: 'other-orga', environment: Environment.BC },
        allowedUsers: [
          getMockedAllowedUser({
            role: StudyRole.Editor,
            account: {
              id: 'allowed-user@example.com',
              organizationVersion: { id: 'orga', activatedLicence: [] },
            },
          }),
        ],
      })
      const user = getMockedDbActualizedAuth(
        {},
        { organizationVersionId: 'orga', accountId: 'allowed-user@example.com' },
      ).user
      mockIsTiltSimplified.mockReturnValue(false)
      mockIsAdminOnOrga.mockReturnValue(false)

      const result = NEWGetAccountRoleOnStudy(user, minimalStudy)

      expect(result).toBe(StudyRole.Editor)
    })

    it('should return reader if user is in allowedUser but does not have sufficient level', () => {
      const minimalStudy = getMockedMinimalStudy({
        level: Level.Advanced,
        organizationVersion: { id: 'other-orga', environment: Environment.BC },
        allowedUsers: [
          getMockedAllowedUser({
            account: { id: 'allowed-user@example.com', organizationVersion: { id: 'orga', activatedLicence: [] } },
          }),
        ],
      })
      const user = getMockedDbActualizedAuth(
        {},
        { organizationVersionId: 'orga', accountId: 'allowed-user@example.com', level: Level.Initial },
      ).user
      mockIsTiltSimplified.mockReturnValue(false)
      mockIsAdminOnOrga.mockReturnValue(false)
      mockHasSufficientLevel.mockReturnValue(false)

      const result = NEWGetAccountRoleOnStudy(user, minimalStudy)

      expect(result).toBe(StudyRole.Reader)
    })

    it('should return editor if study is public and user is in orga', () => {
      const minimalStudy = getMockedMinimalStudy({
        organizationVersion: { id: 'orga', environment: Environment.BC },
        allowedUsers: [],
        isPublic: true,
      })
      const user = getMockedDbActualizedAuth(
        {},
        { organizationVersionId: 'orga', accountId: 'allowed-user@example.com', role: Role.COLLABORATOR },
      ).user
      mockIsTiltSimplified.mockReturnValue(false)
      mockIsInOrgaOrParent.mockReturnValue(true)
      mockGetUserRoleOnPublicStudy.mockReturnValue(StudyRole.Editor)

      const result = NEWGetAccountRoleOnStudy(user, minimalStudy)

      expect(result).toBe(StudyRole.Editor)
    })

    it('should return reader if study is public and user is in orga but does not have sufficient level', () => {
      const minimalStudy = getMockedMinimalStudy({
        level: Level.Advanced,
        organizationVersion: { id: 'orga', environment: Environment.BC },
        allowedUsers: [],
        isPublic: true,
      })
      const user = getMockedDbActualizedAuth(
        {},
        { organizationVersionId: 'orga', accountId: 'allowed-user@example.com', level: Level.Initial },
      ).user
      mockIsTiltSimplified.mockReturnValue(false)
      mockIsInOrgaOrParent.mockReturnValue(true)
      mockHasSufficientLevel.mockReturnValue(false)

      const result = NEWGetAccountRoleOnStudy(user, minimalStudy)

      expect(result).toBe(StudyRole.Reader)
    })
  })
})
