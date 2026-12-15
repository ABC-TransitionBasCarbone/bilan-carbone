import * as studyUtilsModule from '@/utils/study'
import {
  CourseSessionType,
  EngagementPhase,
  Environment,
  Export,
  Import,
  Role,
  StudyRole,
  SubPost,
  UserStatus,
} from '@abc-transitionbascarbone/common/db/enums'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { expect } from '@jest/globals'
import { v4 as uuidv4 } from 'uuid'
import * as accountModule from '../../db/account'
import * as courseOrganismModule from '../../db/courseOrganism'
import * as courseSessionModule from '../../db/courseSession'
import * as documentModule from '../../db/document'
import * as emissionFactorsModule from '../../db/emissionFactors'
import * as emissionSourcesModule from '../../db/emissionSource'
import * as organizationModule from '../../db/organization'
import * as studyDbModule from '../../db/study'
import { FullStudy } from '../../db/study'
import * as transitionPlanDbModule from '../../db/transitionPlan'
import * as userDbModule from '../../db/user'
import * as authModule from '../../services/auth'
import * as studyPermissionsModule from '../../services/permissions/study'
import * as scalewayModule from '../../services/scaleway'
import * as userModule from '../../services/serverFunctions/user'
import {
  getMockedDuplicateStudyCommand,
  getMockeFullStudy,
  mockedDbFullStudySite,
  TEST_EMAILS,
  TEST_IDS,
} from '../../tests/utils/models/study'
import { getMockedDbActualizedAuth } from '../../tests/utils/models/user'
import * as organizationUtilsModule from '../../utils/organization'
import * as userUtilsModule from '../../utils/user'
import type { AddEngagementActionCommand, CreateStudyCommand, DuplicateSiteCommand } from './study.command'

// TODO: ESM module issue with Jest. Remove these mocks when moving to Vitest
jest.mock('../file', () => ({ download: jest.fn() }))
jest.mock('../scaleway', () => ({ copyFileInBucket: jest.fn() }))
jest.mock('../auth', () => ({ auth: jest.fn() }))
jest.mock('./scaleway', () => ({
  uploadFileToBucket: jest.fn(),
  deleteFileFromBucket: jest.fn(),
  getFileUrlFromBucket: jest.fn(),
  getFileFromBucket: jest.fn(),
}))
jest.mock('next-intl/server', () => ({
  getTranslations: jest.fn(() => (key: string) => key),
}))

jest.mock('uuid', () => ({
  v4: jest.fn(),
}))

jest.mock('../../services/auth', () => ({
  dbActualizedAuth: jest.fn(),
}))
jest.mock('../../db/study', () => ({
  getStudyById: jest.fn(),
  getStudySites: jest.fn(),
  getStudiesSitesFromIds: jest.fn(),
  createStudyEmissionSource: jest.fn(),
  createUserOnStudy: jest.fn(),
  createStudy: jest.fn(),
  updateStudy: jest.fn(),
  updateStudySiteData: jest.fn(),
  updateStudySites: jest.fn(),
  updateStudyEmissionFactorVersion: jest.fn(),
  createContributorOnStudy: jest.fn(),
  createEmissionSourceTags: jest.fn(),
  updateUserOnStudy: jest.fn(),
  getMinimalStudyForRights: jest.fn(),
  getStudyTemplates: jest.fn(),
  getEngagementActionById: jest.fn(),
  createEngagementAction: jest.fn(),
  updateEngagementAction: jest.fn(),
  deleteEngagementAction: jest.fn(),
  getStudyCreationEmissionFactorVersions: jest.fn(),
  getDefaultStudyEmissionFactorVersions: jest.fn(),
}))
jest.mock('../../db/document', () => ({ getDocumentsForStudy: jest.fn() }))
const mockTransaction = {
  document: {
    create: jest.fn(),
  },
  site: {
    create: jest.fn(),
  },
  studySite: {
    create: jest.fn(),
    updateMany: jest.fn(),
  },
}
jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: {
    account: { findMany: jest.fn() },
    $transaction: jest.fn((callback) => callback(mockTransaction)),
  },
}))
jest.mock('../../services/permissions/study', () => ({
  hasEditionRights: jest.fn(),
  canCreateSpecificStudy: jest.fn(),
  canDuplicateStudy: jest.fn(),
  getEnvironmentsForDuplication: jest.fn(),
  canAddContributorOnStudy: jest.fn(),
  canChangeSites: jest.fn(),
  canChangeDates: jest.fn(),
  canChangePublicStatus: jest.fn(),
  canChangeName: jest.fn(),
  canChangeOpeningHours: jest.fn(),
  canAddRightOnStudy: jest.fn(),
  hasEditAccessOnStudy: jest.fn(),
  canSelectEmissionFactorVersions: jest.fn(),
  canUpgradeSourceVersion: jest.fn(),
}))
jest.mock('../../services/permissions/study.utils', () => ({
  isAdminOnStudyOrga: jest.fn(),
}))
jest.mock('../../utils/study', () => ({
  getAccountRoleOnStudy: jest.fn(),
  hasEditionRights: jest.fn(),
  hasSufficientLevel: jest.fn(),
}))
jest.mock('../../db/organization', () => ({
  getOrganizationVersionForRightsCheck: jest.fn(),
  getOrganizationVersionById: jest.fn(),
  getOrganizationWithSitesById: jest.fn(),
  getOrganizationVersionsByOrganizationId: jest.fn(),
  getOrgVersionWithNameById: jest.fn(),
  getOrgSitesWithCNCByOrgVersionId: jest.fn(),
  isOrganizationVersionCR: jest.fn(),
}))
jest.mock('../../db/user', () => ({
  updateAccount: jest.fn(),
  getUserByEmail: jest.fn(),
  getUserApplicationSettings: jest.fn(),
  getUserSourceById: jest.fn(),
}))
jest.mock('../../db/account', () => ({
  addAccount: jest.fn(),
  getAccountByEmailAndOrganizationVersionId: jest.fn(),
  getAccountByEmailAndEnvironment: jest.fn(),
  getAccountsByUserIdsAndEnvironment: jest.fn(),
}))
jest.mock('../../db/courseOrganism', () => ({
  getCourseSessionsForTrainee: jest.fn(),
}))
jest.mock('../../db/courseSession', () => ({
  isCourseProfessor: jest.fn(),
}))
jest.mock('../../services/serverFunctions/user', () => ({
  addUserChecklistItem: jest.fn(),
  sendInvitation: jest.fn(),
  getUserActiveAccounts: jest.fn(),
}))
jest.mock('../../utils/serverResponse', () => ({
  withServerResponse: jest.fn(async (_name, fn) => {
    try {
      const data = await fn()
      return { success: true, data }
    } catch (error) {
      return {
        success: false,
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }),
}))
jest.mock('../../db/emissionFactors', () => ({
  getEmissionFactorsImportActiveVersion: jest.fn(),
  getEmissionFactorVersionsBySource: jest.fn(),
  getEmissionFactorsByImportedIdsAndVersion: jest.fn(),
}))
jest.mock('@/i18n/locale', () => ({ getLocale: jest.fn().mockResolvedValue('fr') }))
jest.mock('../../db/emissionSource', () => ({
  getFamilyTagsForStudy: jest.fn(),
  createEmissionSourcesWithReturn: jest.fn(),
}))
jest.mock('../../utils/user', () => ({
  isAdmin: jest.fn(),
}))
jest.mock('../../utils/organization', () => ({
  canEditOrganizationVersion: jest.fn(),
  hasActiveLicence: jest.fn(() => true),
  isInOrgaOrParent: jest.fn((userOrganizationVersionId, organizationVersion) => {
    if (!userOrganizationVersionId || !organizationVersion) {
      return false
    }
    return (
      userOrganizationVersionId === organizationVersion.id || userOrganizationVersionId === organizationVersion.parentId
    )
  }),
}))
jest.mock('../../utils/number', () => ({
  CA_UNIT_VALUES: { K: 1000, M: 1000000 },
  defaultCAUnit: 'K',
  formatNumber: jest.fn((value: number, decimals: number) => {
    if (isNaN(value)) {
      return '0'
    }
    return value.toFixed(decimals)
  }),
}))
jest.mock('../posts', () => ({
  environmentPostMapping: { BC: 'bc-mapping', CUT: 'cut-mapping', TILT: 'tilt-mapping' },
  subPostsByPostBC: {},
  Post: {
    DechetsDirects: 'DechetsDirects',
    IntrantsBiensEtMatieres: 'IntrantsBiensEtMatieres',
  },
  TiltSimplifiedPost: {},
  subPostsByPostTILTSimplified: {},
  subPostsByPostCUT: {},
  subPostsByPostClickson: {},
  CutPost: {},
  ClicksonPost: {},
}))
jest.mock('../publicodes/simplifiedPublicodesConfig', () => ({
  TILT_SIMPLIFIED_POSTS_CONFIG_VERSION: 'tilt-simplified-posts-v1',
  getSimplifiedPublicodesConfig: jest.fn(),
}))
jest.mock('../../utils/post', () => ({
  withInfobulle: jest.fn(),
  getPost: jest.fn(),
  flattenSubposts: jest.fn(),
}))
jest.mock('../../services/study', () => ({
  AdditionalResultTypes: {},
  ResultType: {},
}))
jest.mock('../results/consolidated', () => ({
  computeResultsByPostFromEmissionSources: jest.fn(),
}))
jest.mock('./study', () => ({}))
jest.mock('../../db/transitionPlan', () => ({
  getTransitionPlanByStudyId: jest.fn(),
  getTransitionPlansWhereStudyIsLinked: jest.fn(),
}))
jest.mock('../../services/serverFunctions/transitionPlan', () => ({
  getLinkedAndExternalStudies: jest.fn(),
}))

const {
  createStudyCommand,
  duplicateStudyCommand,
  duplicateSiteAndEmissionSources,
  changeStudyDates,
  changeStudyName,
  changeStudyPublicStatus,
  changeStudySites,
  changeStudyCinema,
  changeStudyEstablishment,
  duplicateStudyInOtherEnvironment,
  addEngagementAction,
  editEngagementAction,
  deleteEngagementAction,
  newStudyContributor,
  getStudyCreationEmissionFactorOptions,
  simulateStudyEmissionFactorSourceUpgrade,
  upgradeStudyEmissionFactorSource,
} = jest.requireActual('./study')

it('does not expose training jobs or template administration as Server Actions', () => {
  const actions = jest.requireActual('./study')
  expect(actions).not.toHaveProperty('assignTrainingExerciseStudy')
  expect(actions).not.toHaveProperty('assignTrainingCorrectionExerciseStudy')
  expect(actions).not.toHaveProperty('duplicateStudyTemplateForAccounts')
  expect(actions).not.toHaveProperty('setStudyTemplate')
})

const mockedSessionValidator = getMockedDbActualizedAuth({}, { email: TEST_EMAILS.validator })
const mockedSession = getMockedDbActualizedAuth({}, { email: TEST_EMAILS.currentUser })
const mockedSourceStudy = getMockeFullStudy()
const mockedStudyCommand = getMockedDuplicateStudyCommand() as CreateStudyCommand
const mockedEngagementActionCommand: AddEngagementActionCommand = {
  studyId: TEST_IDS.sourceStudy,
  name: 'Action de mobilisation',
  date: '2025-01-01',
  targets: ['target'],
  steps: 'step',
  phase: EngagementPhase.AwarnessAndOutreach,
  description: '',
  sites: [TEST_IDS.site],
}

const mockDbActualizedAuth = authModule.dbActualizedAuth as jest.Mock
const mockGetCourseSessionsForTrainee = jest.mocked(courseOrganismModule.getCourseSessionsForTrainee)
const mockIsCourseProfessor = jest.mocked(courseSessionModule.isCourseProfessor)
const mockGetStudyById = studyDbModule.getStudyById as jest.Mock
const mockGetStudySites = studyDbModule.getStudySites as jest.Mock
const mockCreateStudyEmissionSource = studyDbModule.createStudyEmissionSource as jest.Mock
const mockCreateUserOnStudy = studyDbModule.createUserOnStudy as jest.Mock
const mockCreateStudy = studyDbModule.createStudy as jest.Mock
const mockUpdateStudyEmissionFactorVersion = studyDbModule.updateStudyEmissionFactorVersion as jest.Mock
const mockCreateContributorOnStudy = studyDbModule.createContributorOnStudy as jest.Mock
const mockCreateEmissionSourceTags = studyDbModule.createEmissionSourceTags as jest.Mock
const mockAddUserChecklistItem = userModule.addUserChecklistItem as jest.Mock
const mockSendInvitation = userModule.sendInvitation as jest.Mock
const mockGetOrganizationVersionById = organizationModule.getOrganizationVersionById as jest.Mock
const mockGetOrganizationVersionForRightsCheck = organizationModule.getOrganizationVersionForRightsCheck as jest.Mock
const mockAddAccount = accountModule.addAccount as jest.Mock
const mockGetOrgSitesWithCNCByOrgVersionId = organizationModule.getOrgSitesWithCNCByOrgVersionId as jest.Mock
const mockGetUserByEmail = userDbModule.getUserByEmail as jest.Mock
const mockGetUserApplicationSettings = userDbModule.getUserApplicationSettings as jest.Mock
const mockGetUserSourceById = userDbModule.getUserSourceById as jest.Mock
const mockGetAccountByEmailAndOrganizationVersionId =
  accountModule.getAccountByEmailAndOrganizationVersionId as jest.Mock
const mockGetAccountByEmailAndEnvironment = accountModule.getAccountByEmailAndEnvironment as jest.Mock
const mockGetAccountRoleOnStudy = studyUtilsModule.getAccountRoleOnStudy as jest.Mock
const mockHasSufficientLevel = studyUtilsModule.hasSufficientLevel as jest.Mock
const mockCanCreateSpecificStudy = studyPermissionsModule.canCreateSpecificStudy as jest.Mock
const mockCanDuplicateStudy = studyPermissionsModule.canDuplicateStudy as jest.Mock
const mockCanAddContributorOnStudy = studyPermissionsModule.canAddContributorOnStudy as jest.Mock
const mockHasEditAccessOnStudy = studyPermissionsModule.hasEditAccessOnStudy as jest.Mock
const mockGetEmissionFactorsImportActiveVersion =
  emissionFactorsModule.getEmissionFactorsImportActiveVersion as jest.Mock
const mockGetStudyCreationEmissionFactorVersions = jest.mocked(studyDbModule.getStudyCreationEmissionFactorVersions)
const mockGetDefaultStudyEmissionFactorVersions = jest.mocked(studyDbModule.getDefaultStudyEmissionFactorVersions)
const mockCanSelectEmissionFactorVersions = jest.mocked(studyPermissionsModule.canSelectEmissionFactorVersions)
const mockIsAdmin = userUtilsModule.isAdmin as unknown as jest.Mock
const mockGetFamilyTagsForStudy = emissionSourcesModule.getFamilyTagsForStudy as jest.Mock
const mockCreateEmissionSourcesWithReturn = emissionSourcesModule.createEmissionSourcesWithReturn as jest.Mock
const mockCanChangeSites = studyPermissionsModule.canChangeSites as jest.Mock
const mockCanEditOrganizationVersion = organizationUtilsModule.canEditOrganizationVersion as jest.Mock
const mockCanChangeDates = studyPermissionsModule.canChangeDates as jest.Mock
const mockGetTransitionPlanByStudyId = transitionPlanDbModule.getTransitionPlanByStudyId as jest.Mock
const mockGetTransitionPlansWhereStudyIsLinked =
  transitionPlanDbModule.getTransitionPlansWhereStudyIsLinked as jest.Mock
const mockGetLinkedAndExternalStudies = (
  jest.requireMock('../../services/serverFunctions/transitionPlan') as {
    getLinkedAndExternalStudies: jest.Mock
  }
).getLinkedAndExternalStudies

describe('emission factor version upgrade authorization', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockDbActualizedAuth.mockResolvedValue(mockedSession)
    mockGetStudyById.mockResolvedValue(mockedSourceStudy)
    jest.mocked(emissionFactorsModule.getEmissionFactorVersionsBySource).mockResolvedValue([
      {
        id: 'latest-version',
        source: Import.BaseEmpreinte,
        name: 'Latest',
        archived: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ])
    jest.mocked(studyPermissionsModule.canUpgradeSourceVersion).mockResolvedValue(false)
  })

  it('rejects simulation and upgrade before changing a study', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)

    expect(await simulateStudyEmissionFactorSourceUpgrade(TEST_IDS.sourceStudy, Import.BaseEmpreinte)).toEqual({
      success: false,
      errorMessage: NOT_AUTHORIZED,
    })
    expect(await upgradeStudyEmissionFactorSource(TEST_IDS.sourceStudy, Import.BaseEmpreinte)).toEqual({
      success: false,
      errorMessage: NOT_AUTHORIZED,
    })
    expect(emissionFactorsModule.getEmissionFactorsByImportedIdsAndVersion).not.toHaveBeenCalled()
    expect(mockUpdateStudyEmissionFactorVersion).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })
})

describe('getStudyCreationEmissionFactorOptions', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockDbActualizedAuth.mockResolvedValue(mockedSession)
    mockCanSelectEmissionFactorVersions.mockResolvedValue(false)
  })

  it('rejects unauthenticated requests before checking permissions or loading versions', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    mockDbActualizedAuth.mockResolvedValue(null)

    expect(await getStudyCreationEmissionFactorOptions()).toEqual({
      success: false,
      errorMessage: NOT_AUTHORIZED,
    })
    expect(mockCanSelectEmissionFactorVersions).not.toHaveBeenCalled()
    expect(mockGetStudyCreationEmissionFactorVersions).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('does not load version history when selection is not allowed', async () => {
    expect(await getStudyCreationEmissionFactorOptions()).toEqual({
      success: true,
      data: { canSelectEmissionFactorVersions: false, emissionFactorVersions: [] },
    })
    expect(mockGetStudyCreationEmissionFactorVersions).not.toHaveBeenCalled()
  })

  it('checks permissions and loads versions using the authenticated user', async () => {
    const versions = [{ id: 'old-version', source: Import.BaseEmpreinte, name: 'Old' }]
    mockCanSelectEmissionFactorVersions.mockResolvedValue(true)
    mockGetStudyCreationEmissionFactorVersions.mockResolvedValue(versions)

    expect(await getStudyCreationEmissionFactorOptions()).toEqual({
      success: true,
      data: { canSelectEmissionFactorVersions: true, emissionFactorVersions: versions },
    })
    expect(mockCanSelectEmissionFactorVersions).toHaveBeenCalledWith(
      mockedSession.user.organizationVersionId,
      mockedSession.user.environment,
      mockedSession.user.role,
    )
    expect(mockGetStudyCreationEmissionFactorVersions).toHaveBeenCalledWith(mockedSession.user.environment)
  })

  it('does not load version history when duplicating a study', async () => {
    mockCanSelectEmissionFactorVersions.mockResolvedValue(true)

    expect(await getStudyCreationEmissionFactorOptions(true)).toEqual({
      success: true,
      data: { canSelectEmissionFactorVersions: true, emissionFactorVersions: [] },
    })
    expect(mockGetStudyCreationEmissionFactorVersions).not.toHaveBeenCalled()
  })

  it('surfaces version lookup errors', async () => {
    mockCanSelectEmissionFactorVersions.mockResolvedValue(true)
    mockGetStudyCreationEmissionFactorVersions.mockRejectedValueOnce(new Error('Version lookup failed'))

    expect(await getStudyCreationEmissionFactorOptions()).toEqual({
      success: false,
      errorMessage: 'Version lookup failed',
    })
  })
})

describe('engagement action edit rights', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockDbActualizedAuth.mockResolvedValue(mockedSession)
    mockGetStudyById.mockResolvedValue(mockedSourceStudy)
    mockHasEditAccessOnStudy.mockResolvedValue(false)
  })

  it('denies adding, editing, and deleting actions when the user cannot edit the study', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const [addResult, editResult, deleteResult] = await Promise.all([
      addEngagementAction(mockedEngagementActionCommand),
      editEngagementAction('action-id', mockedEngagementActionCommand),
      deleteEngagementAction('action-id', TEST_IDS.sourceStudy),
    ])

    expect(addResult).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    expect(editResult).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    expect(deleteResult).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    expect(mockHasEditAccessOnStudy).toHaveBeenCalledTimes(3)
    expect(studyDbModule.createEngagementAction).not.toHaveBeenCalled()
    expect(studyDbModule.updateEngagementAction).not.toHaveBeenCalled()
    expect(studyDbModule.deleteEngagementAction).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('does not edit or delete an action from a different study', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    mockHasEditAccessOnStudy.mockResolvedValue(true)
    jest.mocked(studyDbModule.getEngagementActionById).mockResolvedValue({
      id: 'action-id',
      name: 'Action de mobilisation',
      date: new Date('2025-01-01'),
      targets: ['target'],
      steps: 'step',
      phase: EngagementPhase.AwarnessAndOutreach,
      description: '',
      studyId: 'another-study-id',
      createdAt: new Date('2025-01-01'),
      updatedAt: new Date('2025-01-01'),
    })

    const [editResult, deleteResult] = await Promise.all([
      editEngagementAction('action-id', mockedEngagementActionCommand),
      deleteEngagementAction('action-id', TEST_IDS.sourceStudy),
    ])

    expect(editResult).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    expect(deleteResult).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    expect(studyDbModule.updateEngagementAction).not.toHaveBeenCalled()
    expect(studyDbModule.deleteEngagementAction).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })
})

describe('study', () => {
  describe('read-only study actions', () => {
    beforeEach(() => {
      jest.clearAllMocks()
      mockDbActualizedAuth.mockResolvedValue(mockedSession)
      mockGetStudyById.mockResolvedValue(mockedSourceStudy)
    })

    it('awaits permission denial before changing the study name', async () => {
      jest.mocked(studyPermissionsModule.canChangeName).mockResolvedValue(false)

      expect(await changeStudyName({ studyId: TEST_IDS.sourceStudy, name: 'New name' })).toEqual({
        success: false,
        errorMessage: 'Not authorized',
      })
      expect(studyDbModule.updateStudy).not.toHaveBeenCalled()
    })

    it('awaits permission denial before changing public visibility', async () => {
      jest.mocked(studyPermissionsModule.canChangePublicStatus).mockResolvedValue(false)

      expect(await changeStudyPublicStatus({ studyId: TEST_IDS.sourceStudy, isPublic: 'true' })).toEqual({
        success: false,
        errorMessage: 'Not authorized',
      })
      expect(studyDbModule.updateStudy).not.toHaveBeenCalled()
    })

    it('still allows authorized name changes', async () => {
      jest.mocked(studyPermissionsModule.canChangeName).mockResolvedValue(true)

      expect(await changeStudyName({ studyId: TEST_IDS.sourceStudy, name: 'New name' })).toEqual({
        success: true,
        data: undefined,
      })
      expect(studyDbModule.updateStudy).toHaveBeenCalledWith(TEST_IDS.sourceStudy, { name: 'New name' })
    })

    it('awaits permission denial before changing study sites', async () => {
      const mockGetOrganization = organizationModule.getOrganizationWithSitesById as jest.Mock
      mockGetOrganization.mockResolvedValue({ sites: [] })
      mockCanChangeSites.mockResolvedValue(false)

      expect(await changeStudySites(TEST_IDS.sourceStudy, { organizationId: 'org', sites: [] })).toEqual({
        success: false,
        errorMessage: 'Not authorized',
      })
      expect(studyDbModule.updateStudySites).not.toHaveBeenCalled()
    })

    it('awaits permission denial before changing establishment data', async () => {
      const mockGetStudySitesFromIds = studyDbModule.getStudiesSitesFromIds as jest.Mock
      mockGetStudySitesFromIds.mockResolvedValue([{ study: mockedSourceStudy }])
      jest.mocked(studyPermissionsModule.canChangeOpeningHours).mockResolvedValue(false)

      expect(await changeStudyEstablishment(TEST_IDS.studySite, {})).toEqual({
        success: false,
        errorMessage: 'Not authorized',
      })
      expect(studyDbModule.updateStudySiteData).not.toHaveBeenCalled()
    })

    it('awaits permission denial before changing cinema data', async () => {
      const mockGetStudySitesFromIds = studyDbModule.getStudiesSitesFromIds as jest.Mock
      mockGetStudySitesFromIds.mockResolvedValue([{ study: mockedSourceStudy }])
      jest.mocked(studyPermissionsModule.canChangeOpeningHours).mockResolvedValue(false)

      expect(await changeStudyCinema(TEST_IDS.studySite, 'cinema', {})).toEqual({
        success: false,
        errorMessage: 'Not authorized',
      })
      expect(studyDbModule.updateStudySiteData).not.toHaveBeenCalled()
    })

    it('awaits permission denial before cross-environment duplication', async () => {
      mockCanDuplicateStudy.mockResolvedValue(false)

      expect(await duplicateStudyInOtherEnvironment(TEST_IDS.sourceStudy, Environment.COURSE_TILT)).toEqual({
        success: false,
        errorMessage: 'Not authorized',
      })
      expect(mockCreateStudy).not.toHaveBeenCalled()
    })
  })

  describe('duplicateStudyCommand', () => {
    const setupSuccessfullDuplication = () => {
      mockCreateEmissionSourceTags.mockResolvedValue(undefined)
      mockCreateEmissionSourcesWithReturn.mockResolvedValue([{ id: TEST_IDS.emissionSource }])
      mockGetFamilyTagsForStudy.mockResolvedValue([])
      mockDbActualizedAuth.mockResolvedValue(mockedSession)
      mockCanDuplicateStudy.mockResolvedValue(true)
      mockHasSufficientLevel.mockResolvedValue(true)
      mockGetAccountRoleOnStudy.mockReturnValue(StudyRole.Editor)
      mockGetAccountByEmailAndOrganizationVersionId.mockResolvedValue(mockedSessionValidator)
      mockGetOrganizationVersionById.mockImplementation(() =>
        Promise.resolve({
          id: TEST_IDS.orgVersion,
          organization: {
            id: 'organization-id',
            sites: [{ id: TEST_IDS.site }],
          },
          environment: 'BC',
        }),
      )
      mockGetOrgSitesWithCNCByOrgVersionId.mockResolvedValue([{ id: TEST_IDS.site, cnc: null }])
      mockGetUserApplicationSettings.mockResolvedValue({ caUnit: 'K' })
      mockCanCreateSpecificStudy.mockResolvedValue(true)
      mockGetEmissionFactorsImportActiveVersion.mockResolvedValue({ id: 'active-version-id' })
      mockIsAdmin.mockReturnValue(false)
      mockGetStudyById.mockImplementation((id: string) => {
        if (id === TEST_IDS.sourceStudy) {
          return Promise.resolve(mockedSourceStudy)
        }
        if (id === TEST_IDS.newStudy) {
          return Promise.resolve({
            ...mockedSourceStudy,
            id: TEST_IDS.newStudy,
            sites: [{ id: TEST_IDS.newStudySite, site: { id: TEST_IDS.site } }],
          })
        }
        return Promise.resolve(null)
      })
      mockGetStudySites.mockResolvedValue([{ id: TEST_IDS.newStudySite }])
      mockAddUserChecklistItem.mockResolvedValue(undefined)
      mockUpdateStudyEmissionFactorVersion.mockResolvedValue(undefined)
      mockCreateStudyEmissionSource.mockResolvedValue(undefined)
      mockCreateStudy.mockResolvedValue({ id: TEST_IDS.newStudy, sites: [] })
      mockCreateContributorOnStudy.mockResolvedValue(undefined)
      mockIsCourseProfessor.mockResolvedValue(false)
      mockCanSelectEmissionFactorVersions.mockResolvedValue(false)
      mockGetDefaultStudyEmissionFactorVersions.mockImplementation(async (_environment, hasGHGP, _tx, inherited) => {
        if (inherited) {
          return hasGHGP && !inherited.some(({ source }) => source === Import.AIB)
            ? [...inherited, { source: Import.AIB, importVersionId: 'fixed-aib' }]
            : inherited
        }
        return [{ source: Import.BaseEmpreinte, importVersionId: 'course-default' }]
      })
      mockGetOrganizationVersionForRightsCheck.mockResolvedValue(null)
      jest.mocked(documentModule.getDocumentsForStudy).mockResolvedValue([])
    }

    const setupInvitationMocks = () => {
      mockGetUserByEmail.mockResolvedValue({ id: 'existing-user-id', accounts: [] })
      mockGetUserSourceById.mockResolvedValue({ source: 'BC' })
      mockGetAccountByEmailAndEnvironment.mockResolvedValue({ id: 'account-by-email-env-id' })
    }

    beforeEach(() => {
      jest.clearAllMocks()
      setupSuccessfullDuplication()
    })

    it('should successfully duplicate a study with basic data', async () => {
      const result = await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand)

      expect(result).toEqual({ success: true, data: { id: TEST_IDS.newStudy } })
      expect(mockAddUserChecklistItem).toHaveBeenCalled()
      expect(mockCreateUserOnStudy).not.toHaveBeenCalled()
      expect(mockCreateContributorOnStudy).not.toHaveBeenCalled()
    })

    it('copies flow documents to independent files when duplicating a study', async () => {
      jest.mocked(documentModule.getDocumentsForStudy).mockResolvedValue([
        {
          id: 'flow',
          name: 'flow.pdf',
          type: 'application/pdf',
          bucketKey: 'original-key',
          bucketETag: 'original-etag',
          studyId: TEST_IDS.sourceStudy,
          uploaderId: 'uploader',
          documentCategory: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])
      jest.mocked(scalewayModule.copyFileInBucket).mockResolvedValue({ key: 'copy-key', ETag: 'copy-etag' })

      expect(await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand)).toEqual({
        success: true,
        data: { id: TEST_IDS.newStudy },
      })
      expect(scalewayModule.copyFileInBucket).toHaveBeenCalledWith('original-key')
      expect(mockTransaction.document.create).toHaveBeenCalledWith({
        data: {
          name: 'flow.pdf',
          type: 'application/pdf',
          bucketKey: 'copy-key',
          bucketETag: 'copy-etag',
          studyId: TEST_IDS.newStudy,
          uploaderId: 'uploader',
        },
      })
    })

    it('fails duplication when copying a flow file fails', async () => {
      jest.mocked(documentModule.getDocumentsForStudy).mockResolvedValue([
        {
          id: 'flow',
          name: 'flow.pdf',
          type: 'application/pdf',
          bucketKey: 'original-key',
          bucketETag: 'original-etag',
          studyId: TEST_IDS.sourceStudy,
          uploaderId: 'uploader',
          documentCategory: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])
      jest.mocked(scalewayModule.copyFileInBucket).mockRejectedValue(new Error('Storage error'))

      expect(await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand)).toEqual({
        success: false,
        errorMessage: 'Storage error',
      })
      expect(mockTransaction.document.create).not.toHaveBeenCalled()
    })

    it('copies flow documents when duplicating to another environment', async () => {
      const source = { ...mockedSourceStudy, emissionSources: [] }
      const mockGetEnvironments = studyPermissionsModule.getEnvironmentsForDuplication as jest.Mock
      const mockGetOrganizationVersions = organizationModule.getOrganizationVersionsByOrganizationId as jest.Mock
      const mockGetOrganizationWithSites = organizationModule.getOrganizationWithSitesById as jest.Mock
      const mockGetAccounts = accountModule.getAccountsByUserIdsAndEnvironment as jest.Mock
      const mockGetActiveAccounts = userModule.getUserActiveAccounts as jest.Mock
      mockGetStudyById.mockImplementation((id: string) =>
        Promise.resolve(id === TEST_IDS.sourceStudy ? source : { ...source, id: TEST_IDS.newStudy }),
      )
      mockGetEnvironments.mockResolvedValue([Environment.COURSE_TILT])
      mockGetOrganizationVersions.mockResolvedValue([
        { id: 'target-organization', environment: Environment.COURSE_TILT },
      ])
      mockGetOrganizationWithSites.mockResolvedValue({ sites: [] })
      mockGetAccounts.mockResolvedValue([])
      mockGetActiveAccounts.mockResolvedValue({
        success: true,
        data: [
          { id: 'target-account', organizationVersionId: 'target-organization', environment: Environment.COURSE_TILT },
        ],
      })
      jest.mocked(documentModule.getDocumentsForStudy).mockResolvedValue([
        {
          id: 'flow',
          name: 'flow.pdf',
          type: 'application/pdf',
          bucketKey: 'original-key',
          bucketETag: 'original-etag',
          studyId: TEST_IDS.sourceStudy,
          uploaderId: 'uploader',
          documentCategory: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ])
      jest.mocked(scalewayModule.copyFileInBucket).mockResolvedValue({ key: 'copy-key', ETag: 'copy-etag' })

      expect(await duplicateStudyInOtherEnvironment(TEST_IDS.sourceStudy, Environment.COURSE_TILT)).toEqual({
        success: true,
        data: undefined,
      })
      expect(mockTransaction.document.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ studyId: TEST_IDS.newStudy, bucketKey: 'copy-key' }),
        }),
      )
    })

    describe('course session at creation', () => {
      it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
        'copies the enrolled session type in %s',
        async (environment) => {
          mockDbActualizedAuth.mockResolvedValue({
            ...mockedSession,
            user: { ...mockedSession.user, environment },
          })
          mockGetCourseSessionsForTrainee.mockResolvedValue([{ type: CourseSessionType.INITIAL }])

          const result = await createStudyCommand(mockedStudyCommand)

          expect(result.success).toBe(true)
          expect(mockGetCourseSessionsForTrainee).toHaveBeenCalledWith(
            mockedSession.user.accountId,
            environment,
            undefined,
          )
          expect(mockGetDefaultStudyEmissionFactorVersions).toHaveBeenCalledWith(
            environment,
            false,
            undefined,
            undefined,
          )
          expect(mockCreateStudy).toHaveBeenCalledWith(
            expect.objectContaining({ courseSessionType: CourseSessionType.INITIAL }),
            environment,
            true,
            undefined,
            [{ source: Import.BaseEmpreinte, importVersionId: 'course-default' }],
          )
        },
      )

      it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
        'rejects creation without a session in %s',
        async (environment) => {
          mockDbActualizedAuth.mockResolvedValue({
            ...mockedSession,
            user: { ...mockedSession.user, environment },
          })
          mockGetCourseSessionsForTrainee.mockResolvedValue([])

          const result = await createStudyCommand(mockedStudyCommand)

          expect(result).toEqual({ success: false, errorMessage: 'noCourseSession' })
          expect(mockCreateStudy).not.toHaveBeenCalled()
        },
      )

      it('does not create a study when default versions are unavailable', async () => {
        mockDbActualizedAuth.mockResolvedValue({
          ...mockedSession,
          user: { ...mockedSession.user, environment: Environment.COURSE_BC },
        })
        mockGetCourseSessionsForTrainee.mockResolvedValue([{ type: CourseSessionType.INITIAL }])
        mockGetDefaultStudyEmissionFactorVersions.mockRejectedValue(new Error('missingDefaultEmissionFactorVersions'))

        expect(await createStudyCommand(mockedStudyCommand)).toEqual({
          success: false,
          errorMessage: 'missingDefaultEmissionFactorVersions',
        })
        expect(mockCreateStudy).not.toHaveBeenCalled()
      })

      it('rejects ambiguous registrations rather than choosing an arbitrary session', async () => {
        mockDbActualizedAuth.mockResolvedValue({
          ...mockedSession,
          user: { ...mockedSession.user, environment: Environment.COURSE_BC },
        })
        mockGetCourseSessionsForTrainee.mockResolvedValue([
          { type: CourseSessionType.INITIAL },
          { type: CourseSessionType.PROFESSIONNEL },
        ])

        const result = await createStudyCommand(mockedStudyCommand)

        expect(result).toEqual({ success: false, errorMessage: 'multipleCourseSessions' })
        expect(mockCreateStudy).not.toHaveBeenCalled()
      })

      it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
        'lets a professor create a study on their own organization in %s',
        async (environment) => {
          mockDbActualizedAuth.mockResolvedValue({
            ...mockedSession,
            user: { ...mockedSession.user, environment, organizationVersionId: TEST_IDS.orgVersion },
          })
          mockIsCourseProfessor.mockResolvedValue(true)

          const result = await createStudyCommand({ ...mockedStudyCommand, organizationVersionId: TEST_IDS.orgVersion })

          expect(result.success).toBe(true)
          expect(mockGetCourseSessionsForTrainee).not.toHaveBeenCalled()
          expect(mockCreateStudy).toHaveBeenCalledWith(
            expect.objectContaining({ courseSessionType: null }),
            environment,
            true,
            undefined,
            [{ source: Import.BaseEmpreinte, importVersionId: 'course-default' }],
          )
        },
      )

      it('lets a professor create a study on a child organization', async () => {
        const childOrganizationVersionId = 'child-org-version'
        mockDbActualizedAuth.mockResolvedValue({
          ...mockedSession,
          user: {
            ...mockedSession.user,
            environment: Environment.COURSE_BC,
            organizationVersionId: TEST_IDS.orgVersion,
          },
        })
        mockIsCourseProfessor.mockResolvedValue(true)
        mockGetOrganizationVersionForRightsCheck.mockResolvedValue({
          id: childOrganizationVersionId,
          parentId: TEST_IDS.orgVersion,
        })

        const result = await createStudyCommand({
          ...mockedStudyCommand,
          organizationVersionId: childOrganizationVersionId,
        })

        expect(result.success).toBe(true)
        expect(mockGetCourseSessionsForTrainee).not.toHaveBeenCalled()
        expect(mockCreateStudy).toHaveBeenCalledWith(
          expect.objectContaining({
            courseSessionType: null,
            organizationVersion: { connect: { id: childOrganizationVersionId } },
          }),
          Environment.COURSE_BC,
          true,
          undefined,
          [{ source: Import.BaseEmpreinte, importVersionId: 'course-default' }],
        )
      })

      it('prevents a professor from creating a study on another organization', async () => {
        mockDbActualizedAuth.mockResolvedValue({
          ...mockedSession,
          user: {
            ...mockedSession.user,
            environment: Environment.COURSE_BC,
            organizationVersionId: TEST_IDS.orgVersion,
          },
        })
        mockIsCourseProfessor.mockResolvedValue(true)

        const result = await createStudyCommand({ ...mockedStudyCommand, organizationVersionId: 'client-org-version' })

        expect(result).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
        expect(mockCreateStudy).not.toHaveBeenCalled()
      })

      it.each([Environment.BC, Environment.TILT])('does not require a course session in %s', async (environment) => {
        mockDbActualizedAuth.mockResolvedValue({
          ...mockedSession,
          user: { ...mockedSession.user, environment },
        })

        const result = await createStudyCommand(mockedStudyCommand)

        expect(result.success).toBe(true)
        expect(mockGetCourseSessionsForTrainee).not.toHaveBeenCalled()
        expect(mockGetDefaultStudyEmissionFactorVersions).not.toHaveBeenCalled()
        expect(mockCreateStudy).toHaveBeenCalledWith(
          expect.objectContaining({ courseSessionType: null }),
          environment,
          true,
          undefined,
        )
      })

      it.each([Environment.BC, Environment.TILT, Environment.CUT, Environment.CLICKSON])(
        'allows a super admin to select an older emission factor version in %s',
        async (environment) => {
          const selectedVersion = { source: Import.BaseEmpreinte, importVersionId: 'old-base-version' }
          mockDbActualizedAuth.mockResolvedValue({
            ...mockedSession,
            user: { ...mockedSession.user, environment, role: Role.SUPER_ADMIN },
          })
          mockCanSelectEmissionFactorVersions.mockResolvedValue(true)
          mockGetStudyCreationEmissionFactorVersions.mockResolvedValue([
            { id: selectedVersion.importVersionId, source: selectedVersion.source, name: 'Old' },
          ])

          const result = await createStudyCommand({
            ...mockedStudyCommand,
            emissionFactorVersions: [selectedVersion],
          })

          expect(result.success).toBe(true)
          expect(mockGetDefaultStudyEmissionFactorVersions).not.toHaveBeenCalled()
          expect(mockGetStudyCreationEmissionFactorVersions).toHaveBeenCalledWith(environment)
          expect(mockCreateStudy).toHaveBeenCalledWith(
            expect.objectContaining({ courseSessionType: null }),
            environment,
            true,
            undefined,
            [selectedVersion],
          )
        },
      )

      it('allows a course professor to select an emission factor version', async () => {
        const selectedVersion = { source: Import.BaseEmpreinte, importVersionId: 'old-base-version' }
        mockDbActualizedAuth.mockResolvedValue({
          ...mockedSession,
          user: {
            ...mockedSession.user,
            environment: Environment.COURSE_BC,
            organizationVersionId: TEST_IDS.orgVersion,
          },
        })
        mockIsCourseProfessor.mockResolvedValue(true)
        mockCanSelectEmissionFactorVersions.mockResolvedValue(true)
        mockGetStudyCreationEmissionFactorVersions.mockResolvedValue([
          { id: selectedVersion.importVersionId, source: selectedVersion.source, name: 'Old' },
        ])

        const result = await createStudyCommand({
          ...mockedStudyCommand,
          emissionFactorVersions: [selectedVersion],
        })

        expect(result.success).toBe(true)
        expect(mockGetDefaultStudyEmissionFactorVersions).not.toHaveBeenCalled()
        expect(mockCreateStudy).toHaveBeenCalledWith(
          expect.objectContaining({ courseSessionType: null }),
          Environment.COURSE_BC,
          true,
          undefined,
          [selectedVersion],
        )
      })

      it('rejects an emission factor version that does not match its source', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
        const selectedVersion = { source: Import.BaseEmpreinte, importVersionId: 'old-base-version' }
        mockDbActualizedAuth.mockResolvedValue({
          ...mockedSession,
          user: { ...mockedSession.user, environment: Environment.BC, role: Role.SUPER_ADMIN },
        })
        mockCanSelectEmissionFactorVersions.mockResolvedValue(true)
        mockGetStudyCreationEmissionFactorVersions.mockResolvedValue([
          { id: 'latest-base-version', source: Import.BaseEmpreinte, name: 'Latest' },
          { id: selectedVersion.importVersionId, source: Import.AIB, name: 'Other' },
        ])

        const result = await createStudyCommand({
          ...mockedStudyCommand,
          emissionFactorVersions: [selectedVersion],
        })

        expect(result).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
        expect(mockCreateStudy).not.toHaveBeenCalled()
        consoleError.mockRestore()
      })

      it('rejects a version belonging to a source unavailable in the environment', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
        mockCanSelectEmissionFactorVersions.mockResolvedValue(true)
        mockGetStudyCreationEmissionFactorVersions.mockResolvedValue([
          { id: 'base-version', source: Import.BaseEmpreinte, name: 'Base' },
        ])

        const result = await createStudyCommand({
          ...mockedStudyCommand,
          emissionFactorVersions: [{ source: Import.CLICKSON, importVersionId: 'clickson-version' }],
        })

        expect(result).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
        expect(mockCreateStudy).not.toHaveBeenCalled()
        consoleError.mockRestore()
      })

      it('rejects emission factor version overrides from non-trainers', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)

        const result = await createStudyCommand({
          ...mockedStudyCommand,
          emissionFactorVersions: [{ source: Import.BaseEmpreinte, importVersionId: 'old-base-version' }],
        })

        expect(result).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
        expect(mockCreateStudy).not.toHaveBeenCalled()
        consoleError.mockRestore()
      })

      it.each([Environment.CUT, Environment.CLICKSON])(
        'rejects version selection when permission is denied in %s',
        async (environment) => {
          const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
          mockDbActualizedAuth.mockResolvedValue({
            ...mockedSession,
            user: { ...mockedSession.user, environment, role: Role.SUPER_ADMIN },
          })

          const result = await createStudyCommand({
            ...mockedStudyCommand,
            emissionFactorVersions: [{ source: Import.BaseEmpreinte, importVersionId: 'old-base-version' }],
          })

          expect(result).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
          expect(mockCanSelectEmissionFactorVersions).toHaveBeenCalledWith(
            mockedSession.user.organizationVersionId,
            environment,
            Role.SUPER_ADMIN,
            undefined,
          )
          expect(mockCreateStudy).not.toHaveBeenCalled()
          consoleError.mockRestore()
        },
      )

      it('uses the enrolled session type when duplicating, within the existing transaction', async () => {
        mockDbActualizedAuth.mockResolvedValue({
          ...mockedSession,
          user: { ...mockedSession.user, environment: Environment.COURSE_BC },
        })
        mockGetCourseSessionsForTrainee.mockResolvedValue([{ type: CourseSessionType.PROFESSIONNEL }])
        mockGetDefaultStudyEmissionFactorVersions.mockResolvedValue([
          { source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion },
        ])

        const result = await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand)

        expect(result.success).toBe(true)
        expect(mockGetDefaultStudyEmissionFactorVersions).toHaveBeenCalledWith(
          Environment.COURSE_BC,
          false,
          expect.objectContaining(mockTransaction),
          [{ source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion }],
        )
        expect(mockGetCourseSessionsForTrainee).toHaveBeenCalledWith(
          mockedSession.user.accountId,
          Environment.COURSE_BC,
          expect.objectContaining(mockTransaction),
        )
        expect(mockCreateStudy).toHaveBeenCalledWith(
          expect.objectContaining({ courseSessionType: CourseSessionType.PROFESSIONNEL }),
          Environment.COURSE_BC,
          true,
          mockTransaction,
          [{ source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion }],
          [{ source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion }],
        )
      })

      it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
        'copies inherited versions without checking training defaults in %s',
        async (environment) => {
          mockDbActualizedAuth.mockResolvedValue({
            ...mockedSession,
            user: { ...mockedSession.user, environment },
          })
          mockGetCourseSessionsForTrainee.mockResolvedValue([{ type: CourseSessionType.INITIAL }])

          expect(await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand)).toEqual({
            success: true,
            data: { id: TEST_IDS.newStudy },
          })
          expect(mockCreateStudy).toHaveBeenCalledWith(
            expect.anything(),
            environment,
            true,
            mockTransaction,
            [{ source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion }],
            [{ source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion }],
          )
        },
      )

      it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
        'preserves the inherited AIB version when keeping GHGP in %s',
        async (environment) => {
          mockDbActualizedAuth.mockResolvedValue({
            ...mockedSession,
            user: { ...mockedSession.user, environment },
          })
          mockGetCourseSessionsForTrainee.mockResolvedValue([{ type: CourseSessionType.INITIAL }])
          mockGetStudyById.mockResolvedValueOnce(
            getMockeFullStudy({
              emissionFactorVersions: [
                ...mockedSourceStudy.emissionFactorVersions,
                {
                  id: 'aib-version',
                  source: Import.AIB,
                  importVersionId: 'old-aib',
                  importVersion: { id: 'old-aib', source: Import.AIB, name: 'AIB' },
                },
              ],
            }),
          )
          const result = await duplicateStudyCommand(TEST_IDS.sourceStudy, {
            ...mockedStudyCommand,
            exports: [Export.GHGP],
          })

          expect(result.success).toBe(true)
          const inherited = [
            { source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion },
            { source: Import.AIB, importVersionId: 'old-aib' },
          ]
          expect(mockCreateStudy).toHaveBeenCalledWith(
            expect.anything(),
            environment,
            true,
            mockTransaction,
            inherited,
            inherited,
          )
        },
      )

      it('removes AIB and its emission factor links when GHGP is removed', async () => {
        mockDbActualizedAuth.mockResolvedValue({
          ...mockedSession,
          user: { ...mockedSession.user, environment: Environment.COURSE_BC },
        })
        mockGetCourseSessionsForTrainee.mockResolvedValue([{ type: CourseSessionType.INITIAL }])
        mockGetStudyById.mockResolvedValueOnce(
          getMockeFullStudy({
            emissionFactorVersions: [
              ...mockedSourceStudy.emissionFactorVersions,
              {
                id: 'aib-version',
                source: Import.AIB,
                importVersionId: 'old-aib',
                importVersion: { id: 'old-aib', source: Import.AIB, name: 'AIB' },
              },
            ],
            emissionSources: [
              {
                ...mockedSourceStudy.emissionSources[0],
                emissionFactor: { ...mockedSourceStudy.emissionSources[0].emissionFactor, importedFrom: Import.AIB },
              },
            ],
          }),
        )

        expect(await duplicateStudyCommand(TEST_IDS.sourceStudy, { ...mockedStudyCommand, exports: [] })).toEqual({
          success: true,
          data: { id: TEST_IDS.newStudy },
        })
        const inherited = [{ source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion }]
        expect(mockCreateStudy).toHaveBeenCalledWith(
          expect.anything(),
          Environment.COURSE_BC,
          true,
          mockTransaction,
          inherited,
          inherited,
        )
        expect(mockCreateEmissionSourcesWithReturn).toHaveBeenCalledWith(
          expect.arrayContaining([expect.objectContaining({ emissionFactorId: null })]),
          mockTransaction,
        )
      })

      it('adds the training AIB version when enabling GHGP during duplication', async () => {
        mockDbActualizedAuth.mockResolvedValue({
          ...mockedSession,
          user: { ...mockedSession.user, environment: Environment.COURSE_BC },
        })
        mockGetCourseSessionsForTrainee.mockResolvedValue([{ type: CourseSessionType.INITIAL }])
        const result = await duplicateStudyCommand(TEST_IDS.sourceStudy, {
          ...mockedStudyCommand,
          exports: [Export.GHGP],
        })

        expect(result.success).toBe(true)
        expect(mockGetDefaultStudyEmissionFactorVersions).toHaveBeenCalledWith(
          Environment.COURSE_BC,
          true,
          expect.objectContaining(mockTransaction),
          [{ source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion }],
        )
        expect(mockCreateStudy).toHaveBeenCalledWith(
          expect.anything(),
          Environment.COURSE_BC,
          true,
          mockTransaction,
          [
            { source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion },
            { source: Import.AIB, importVersionId: 'fixed-aib' },
          ],
          [{ source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion }],
        )
      })

      it('rejects enabling GHGP when no AIB version is available', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
        mockDbActualizedAuth.mockResolvedValue({
          ...mockedSession,
          user: { ...mockedSession.user, environment: Environment.COURSE_BC },
        })
        mockGetCourseSessionsForTrainee.mockResolvedValue([{ type: CourseSessionType.INITIAL }])
        mockGetDefaultStudyEmissionFactorVersions.mockRejectedValue(new Error('missingDefaultEmissionFactorVersions'))

        expect(
          await duplicateStudyCommand(TEST_IDS.sourceStudy, { ...mockedStudyCommand, exports: [Export.GHGP] }),
        ).toEqual({ success: false, errorMessage: 'missingDefaultEmissionFactorVersions' })
        expect(mockCreateStudy).not.toHaveBeenCalled()
        consoleError.mockRestore()
      })

      it('preserves inherited versions for trainers without consulting training defaults', async () => {
        mockDbActualizedAuth.mockResolvedValue({
          ...mockedSession,
          user: {
            ...mockedSession.user,
            environment: Environment.COURSE_BC,
            organizationVersionId: mockedStudyCommand.organizationVersionId,
          },
        })
        mockIsCourseProfessor.mockResolvedValue(true)

        const result = await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand)

        expect(result.success).toBe(true)
        expect(mockGetDefaultStudyEmissionFactorVersions).not.toHaveBeenCalled()
        expect(mockCreateStudy).toHaveBeenCalledWith(
          expect.anything(),
          Environment.COURSE_BC,
          true,
          mockTransaction,
          undefined,
          [{ source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion }],
        )
      })
    })

    describe('Authentication and Authorization', () => {
      it('should return error when user is not authenticated', async () => {
        mockDbActualizedAuth.mockResolvedValue(null)

        const result = await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand)
        expect(result).toEqual({ success: false, errorMessage: 'Not authorized' })
      })

      it('should return error when source study is not found', async () => {
        mockGetStudyById.mockResolvedValue(null)

        const result = await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand)
        expect(result).toEqual({ success: false, errorMessage: 'Not authorized' })
      })

      it('should return error when user cannot duplicate source study', async () => {
        mockCanDuplicateStudy.mockResolvedValue(false)

        const result = await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand)
        expect(result).toEqual({ success: false, errorMessage: 'Not authorized' })
      })
    })

    describe('Data Duplication', () => {
      it('should duplicate emission factor versions', async () => {
        await duplicateStudyCommand(TEST_IDS.sourceStudy, {
          ...mockedStudyCommand,
          emissionFactorVersions: [{ source: Import.BaseEmpreinte, importVersionId: 'requested-version' }],
        })

        expect(mockCreateStudy).toHaveBeenCalledWith(
          expect.anything(),
          Environment.BC,
          true,
          mockTransaction,
          undefined,
          [{ source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion }],
        )
      })

      it('should duplicate emission sources with correct site mapping', async () => {
        await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand)

        expect(mockCreateEmissionSourcesWithReturn).toHaveBeenCalledWith(
          expect.arrayContaining([
            expect.objectContaining({
              name: 'Test Emission Source',
              value: 100,
              studyId: TEST_IDS.newStudy,
              studySiteId: TEST_IDS.newStudySite,
              emissionFactorId: TEST_IDS.emissionFactor,
              validated: false,
            }),
          ]),
          mockTransaction,
        )
      })

      it('should duplicate emission sources with tags from multiple tag families', async () => {
        const mockUuidv4 = jest.mocked(uuidv4)
        mockUuidv4
          .mockReturnValueOnce('created-es-1' as unknown as Uint8Array)
          .mockReturnValueOnce('created-es-2' as unknown as Uint8Array)

        const sourceTagFamilies = [
          {
            id: 'family-0-id',
            name: 'DEFAULT_FAMILY_TAG',
            tags: [],
          },
          {
            id: 'family-1-id',
            name: 'Scope',
            tags: [
              { id: 'tag-1-id', name: 'Scope 1', color: '#FF0000', familyName: 'Scope' },
              { id: 'tag-2-id', name: 'Scope 2', color: '#00FF00', familyName: 'Scope' },
            ],
          },
          {
            id: 'family-2-id',
            name: 'Category',
            tags: [
              { id: 'tag-3-id', name: 'Transport', color: '#0000FF', familyName: 'Category' },
              { id: 'tag-4-id', name: 'Energy', color: '#FFFF00', familyName: 'Category' },
            ],
          },
        ]

        const targetTagFamilies = [
          {
            id: 'target-family-0-id',
            name: 'DEFAULT_FAMILY_TAG',
            tags: [],
          },
          {
            id: 'target-family-1-id',
            name: 'Scope',
            tags: [
              { id: 'target-tag-1-id', name: 'Scope 1', color: '#FF0000' },
              { id: 'target-tag-2-id', name: 'Scope 2', color: '#00FF00' },
            ],
          },
          {
            id: 'target-family-2-id',
            name: 'Category',
            tags: [
              { id: 'target-tag-3-id', name: 'Transport', color: '#0000FF' },
              { id: 'target-tag-4-id', name: 'Energy', color: '#FFFF00' },
            ],
          },
        ]

        const sourceStudyWithTags = getMockeFullStudy({
          emissionSources: [
            {
              ...mockedSourceStudy.emissionSources[0],
              id: 'source-es-1',
              name: 'Emission Source 1',
              value: 100,
              studySite: { id: TEST_IDS.studySite, site: { id: TEST_IDS.site } },
              emissionSourceTags: [
                { tag: { id: 'tag-1-id', name: 'Scope 1' } },
                { tag: { id: 'tag-3-id', name: 'Transport' } },
              ],
            },
            {
              ...mockedSourceStudy.emissionSources[0],
              id: 'source-es-2',
              name: 'Emission Source 2',
              value: 200,
              studySite: { id: TEST_IDS.studySite, site: { id: TEST_IDS.site } },
              emissionSourceTags: [
                { tag: { id: 'tag-2-id', name: 'Scope 2' } },
                { tag: { id: 'tag-4-id', name: 'Energy' } },
              ],
            },
          ],
          tagFamilies: sourceTagFamilies,
        })

        mockGetFamilyTagsForStudy.mockResolvedValue(sourceTagFamilies)
        mockCreateEmissionSourcesWithReturn.mockResolvedValue([{ id: 'created-es-1' }, { id: 'created-es-2' }])

        mockGetStudyById.mockImplementation((id: string) => {
          if (id === TEST_IDS.sourceStudy) {
            return Promise.resolve(sourceStudyWithTags)
          }
          if (id === TEST_IDS.newStudy) {
            return Promise.resolve({
              ...sourceStudyWithTags,
              id: TEST_IDS.newStudy,
              sites: [{ id: TEST_IDS.newStudySite, site: { id: TEST_IDS.site } }],
              tagFamilies: targetTagFamilies,
            })
          }
          return Promise.resolve(null)
        })

        await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand)

        expect(mockCreateStudy).toHaveBeenCalledWith(
          expect.objectContaining({
            tagFamilies: {
              create: sourceTagFamilies.map((tagFamily) => ({
                name: tagFamily.name,
                tags: {
                  create: tagFamily.tags.map((tag) => ({ name: tag.name, color: tag.color })),
                },
              })),
            },
          }),
          Environment.BC,
          true,
          mockTransaction,
          undefined,
          [{ source: Import.BaseEmpreinte, importVersionId: TEST_IDS.importVersion }],
        )

        expect(mockCreateEmissionSourcesWithReturn).toHaveBeenCalledWith(
          [
            expect.objectContaining({
              name: 'Emission Source 1',
              value: 100,
              studyId: TEST_IDS.newStudy,
              studySiteId: TEST_IDS.newStudySite,
            }),
            expect.objectContaining({
              name: 'Emission Source 2',
              value: 200,
              studyId: TEST_IDS.newStudy,
              studySiteId: TEST_IDS.newStudySite,
            }),
          ],
          mockTransaction,
        )

        expect(mockCreateEmissionSourceTags).toHaveBeenCalledWith(
          [
            { emissionSourceId: 'created-es-1', tagId: 'target-tag-1-id' },
            { emissionSourceId: 'created-es-1', tagId: 'target-tag-3-id' },
            { emissionSourceId: 'created-es-2', tagId: 'target-tag-2-id' },
            { emissionSourceId: 'created-es-2', tagId: 'target-tag-4-id' },
          ],
          mockTransaction,
        )
      })
    })

    describe('Team and Contributor Invitations', () => {
      beforeEach(() => {
        setupInvitationMocks()
      })

      it('should invite existing team members when flag is true', async () => {
        const result = await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand, true, false)

        expect(result).toEqual({ success: true, data: { id: TEST_IDS.newStudy } })
        expect(mockCreateUserOnStudy).toHaveBeenCalled()
        expect(mockCreateContributorOnStudy).not.toHaveBeenCalled()
      })

      it('should invite existing contributors when flag is true', async () => {
        const result = await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand, false, true)

        expect(result).toEqual({ success: true, data: { id: TEST_IDS.newStudy } })
        expect(mockCreateContributorOnStudy).toHaveBeenCalled()
        expect(mockCreateUserOnStudy).not.toHaveBeenCalled()
      })

      it('should keep a new environment account validated for an already active study contributor', async () => {
        const study = {
          id: 'study-id',
          organizationVersionId: 'target-organization-version-id',
          organizationVersion: {
            id: 'target-organization-version-id',
            environment: Environment.TILT,
            organization: { name: 'Target organization' },
          },
          allowedUsers: [],
        }
        const account = { id: 'new-environment-account-id', status: UserStatus.VALIDATED }
        mockGetStudyById.mockResolvedValue(study)
        mockGetOrganizationVersionById.mockResolvedValue(study.organizationVersion)
        mockGetAccountByEmailAndOrganizationVersionId.mockResolvedValue(null)
        mockGetUserByEmail.mockResolvedValue({
          id: 'existing-user-id',
          accounts: [{ environment: Environment.BC, status: UserStatus.ACTIVE }],
        })
        mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
        mockAddAccount.mockResolvedValue(account)
        mockCanAddContributorOnStudy.mockReturnValue(true)

        const result = await newStudyContributor({
          studyId: study.id,
          email: 'contributor@example.com',
          firstName: 'Contributor',
          subPosts: { default: [SubPost.Achats] },
        })

        expect(result).toEqual({ success: true, data: undefined })
        expect(mockAddAccount).toHaveBeenCalledWith(
          expect.objectContaining({ environment: Environment.TILT, status: UserStatus.VALIDATED }),
        )
        expect(mockSendInvitation).toHaveBeenCalledWith(
          expect.any(String),
          study,
          study.organizationVersion.organization,
          expect.any(Object),
          '',
          Environment.TILT,
          account,
        )
      })

      it('should skip current user when inviting team members', async () => {
        const studyWithCurrentUser = getMockeFullStudy({
          allowedUsers: [
            {
              id: 'current-user-study-id',
              account: { user: { email: TEST_EMAILS.currentUser } },
              role: StudyRole.Editor,
            },
          ],
        })
        mockGetStudyById.mockImplementation((id: string) => {
          if (id === TEST_IDS.sourceStudy) {
            return Promise.resolve(studyWithCurrentUser)
          }
          if (id === TEST_IDS.newStudy) {
            return Promise.resolve({
              ...studyWithCurrentUser,
              id: TEST_IDS.newStudy,
              sites: [{ id: TEST_IDS.newStudySite, site: { id: TEST_IDS.site } }],
            })
          }
          return Promise.resolve(null)
        })

        const result = await duplicateStudyCommand(TEST_IDS.sourceStudy, mockedStudyCommand, true, false)

        expect(result).toEqual({ success: true, data: { id: TEST_IDS.newStudy } })
        expect(mockCreateUserOnStudy).not.toHaveBeenCalled()
      })
    })
  })

  describe('duplicateSiteAndEmissionSources', () => {
    const createMockEmissionSource = (overrides?: Partial<FullStudy['emissionSources'][0]>) => ({
      id: 'source-es-1',
      name: 'Source Emission',
      value: 100,
      subPost: SubPost.Achats,
      studySite: { id: TEST_IDS.studySite, site: { id: TEST_IDS.site } },
      emissionSourceTags: [],
      emissionFactor: { id: 'ef-1' },
      contributor: null,
      type: null,
      source: null,
      comment: null,
      depreciationPeriod: null,
      hectare: null,
      duration: null,
      reliability: null,
      technicalRepresentativeness: null,
      geographicRepresentativeness: null,
      temporalRepresentativeness: null,
      completeness: null,
      feReliability: null,
      feTechnicalRepresentativeness: null,
      feGeographicRepresentativeness: null,
      feTemporalRepresentativeness: null,
      feCompleteness: null,
      caracterisation: null,
      constructionYear: null,
      validated: true,
      ...overrides,
    })

    const createMockStudySite = (overrides?: Partial<typeof mockedDbFullStudySite>) => ({
      ...mockedDbFullStudySite,
      etp: 1,
      ca: 2,
      volunteerNumber: 3,
      beneficiaryNumber: 4,
      ...overrides,
    })

    const setupIncrementalSiteCreationMocks = () => {
      let siteIdCounter = 1
      mockTransaction.site.create.mockImplementation(async ({ data }) => {
        const id = `new-site-${siteIdCounter++}`
        return { id, ...data }
      })

      let studySiteIdCounter = 1
      mockTransaction.studySite.create.mockImplementation(async ({ data }) => {
        const id = `new-study-site-${studySiteIdCounter++}`
        return { id, ...data }
      })
    }

    const setupMockGetStudyByIdWithNewSites = (baseStudy: FullStudy, newSites: Array<{ id: string; name: string }>) => {
      mockGetStudyById.mockImplementation((studyId: string, _orgId?: string, tx?: unknown) => {
        if (tx) {
          return Promise.resolve({
            ...baseStudy,
            sites: [
              ...baseStudy.sites,
              ...newSites.map((site) =>
                createMockStudySite({
                  id: site.id,
                  site: {
                    ...mockedDbFullStudySite.site,
                    id: site.id.replace('study-site', 'site'),
                    name: site.name,
                  },
                }),
              ),
            ],
          })
        }
        return Promise.resolve(baseStudy)
      })
    }

    const createDuplicateSiteCommand = (overrides?: Partial<DuplicateSiteCommand>): DuplicateSiteCommand => ({
      sourceSiteId: TEST_IDS.studySite,
      targetSiteIds: [],
      newSitesCount: 0,
      organizationId: 'org-id',
      studyId: TEST_IDS.sourceStudy,
      fieldsToDuplicate: ['emissionSources'],
      ...overrides,
    })

    const setupSiteDuplicationMocks = (study = getMockeFullStudy()) => {
      mockDbActualizedAuth.mockResolvedValue(mockedSession)
      mockGetStudyById.mockResolvedValue(study)
      mockCanChangeSites.mockResolvedValue(true)
      mockGetOrganizationVersionById.mockResolvedValue({
        id: TEST_IDS.orgVersion,
        organization: {
          id: 'organization-id',
          sites: [
            { id: TEST_IDS.site, name: 'Site 1' },
            { id: 'site-2', name: 'Site 2' },
          ],
        },
        environment: Environment.BC,
      })
      mockCanEditOrganizationVersion.mockReturnValue(true)
      mockGetFamilyTagsForStudy.mockResolvedValue([])
      mockCreateEmissionSourcesWithReturn.mockResolvedValue([])
      mockCreateEmissionSourceTags.mockResolvedValue(undefined)
      mockTransaction.site.create.mockImplementation(async ({ data }) => ({
        id: `new-site-${Math.random()}`,
        ...data,
      }))
      mockTransaction.studySite.create.mockImplementation(async ({ data }) => ({
        id: `new-study-site-${Math.random()}`,
        ...data,
      }))
      mockTransaction.studySite.updateMany.mockResolvedValue({ count: 0 })
    }

    beforeEach(() => {
      jest.clearAllMocks()
    })

    describe('Authorization', () => {
      it('should return error when user cannot change sites', async () => {
        const study = getMockeFullStudy()
        setupSiteDuplicationMocks(study)
        mockCanChangeSites.mockResolvedValue(false)

        const command = createDuplicateSiteCommand({ targetSiteIds: ['target-site-1'] })

        const result = await duplicateSiteAndEmissionSources(command)
        expect(result).toEqual({ success: false, errorMessage: 'Not authorized' })
      })
    })

    describe('Target sites only', () => {
      it('should duplicate emission sources to existing target sites', async () => {
        const mockUuidv4 = jest.mocked(uuidv4)
        mockUuidv4.mockReturnValueOnce('new-es-1' as unknown as Uint8Array)

        const sourceEmissionSource = createMockEmissionSource()

        const study = getMockeFullStudy({
          sites: [
            createMockStudySite({ id: TEST_IDS.studySite, site: { ...mockedDbFullStudySite.site, id: TEST_IDS.site } }),
            createMockStudySite({ id: 'target-site-1', site: { ...mockedDbFullStudySite.site, id: TEST_IDS.site } }),
          ],
          emissionSources: [sourceEmissionSource],
        })

        setupSiteDuplicationMocks(study)
        setupMockGetStudyByIdWithNewSites(study, [])

        const command = createDuplicateSiteCommand({
          targetSiteIds: ['target-site-1'],
          fieldsToDuplicate: ['emissionSources', 'etp', 'ca', 'volunteerNumber', 'beneficiaryNumber'],
        })

        mockCreateEmissionSourcesWithReturn.mockResolvedValue([{ id: 'new-es-1' }])

        const result = await duplicateSiteAndEmissionSources(command)

        expect(result).toEqual({ success: true, data: undefined })
        expect(mockCreateEmissionSourcesWithReturn).toHaveBeenCalledWith(
          expect.arrayContaining([
            expect.objectContaining({
              name: 'Source Emission',
              value: 100,
              studyId: TEST_IDS.sourceStudy,
              validated: false,
            }),
          ]),
          mockTransaction,
        )
        expect(mockTransaction.site.create).toHaveBeenCalledTimes(0)
        expect(mockTransaction.studySite.updateMany).toHaveBeenCalledTimes(1)
        expect(mockTransaction.studySite.updateMany).toHaveBeenCalledWith({
          where: { id: { in: ['target-site-1'] } },
          data: { etp: 1, ca: 2, volunteerNumber: 3, beneficiaryNumber: 4 },
        })
      })
    })

    describe('New sites only', () => {
      it('should create new sites and duplicate emission sources to them', async () => {
        const mockUuidv4 = jest.mocked(uuidv4)
        mockUuidv4.mockReturnValueOnce('new-es-1' as unknown as Uint8Array)

        const sourceEmissionSource = createMockEmissionSource()

        const study = getMockeFullStudy({
          sites: [
            createMockStudySite({
              id: TEST_IDS.studySite,
              site: { ...mockedDbFullStudySite.site, id: TEST_IDS.site, name: 'Original Site' },
            }),
          ],
          emissionSources: [sourceEmissionSource],
        })

        setupSiteDuplicationMocks(study)
        setupIncrementalSiteCreationMocks()
        setupMockGetStudyByIdWithNewSites(study, [
          { id: 'new-study-site-1', name: 'Original Site - Copie 1' },
          { id: 'new-study-site-2', name: 'Original Site - Copie 2' },
        ])

        const command = createDuplicateSiteCommand({
          newSitesCount: 2,
          fieldsToDuplicate: ['emissionSources', 'etp', 'ca', 'volunteerNumber', 'beneficiaryNumber'],
        })

        mockCreateEmissionSourcesWithReturn.mockResolvedValue([{ id: 'new-es-1' }, { id: 'new-es-2' }])

        const result = await duplicateSiteAndEmissionSources(command)

        expect(result).toEqual({ success: true, data: undefined })
        expect(mockCreateEmissionSourcesWithReturn).toHaveBeenCalledTimes(1)
        expect(mockTransaction.site.create).toHaveBeenCalledTimes(2)

        expect(mockTransaction.site.create).toHaveBeenNthCalledWith(1, {
          data: expect.objectContaining({
            name: 'Original Site - Copie 1',
            etp: 1,
            ca: 2,
            volunteerNumber: 3,
            beneficiaryNumber: 4,
            organization: { connect: { id: 'org-id' } },
          }),
        })

        expect(mockTransaction.site.create).toHaveBeenNthCalledWith(2, {
          data: expect.objectContaining({
            name: 'Original Site - Copie 2',
            etp: 1,
            ca: 2,
            volunteerNumber: 3,
            beneficiaryNumber: 4,
            organization: { connect: { id: 'org-id' } },
          }),
        })
      })
    })

    describe('Both target sites and new sites', () => {
      it('should duplicate to both existing and new sites', async () => {
        const mockUuidv4 = jest.mocked(uuidv4)
        mockUuidv4
          .mockReturnValueOnce('new-es-1' as unknown as Uint8Array)
          .mockReturnValueOnce('new-es-2' as unknown as Uint8Array)

        const sourceEmissionSource = createMockEmissionSource()

        const study = getMockeFullStudy({
          sites: [
            createMockStudySite({
              id: TEST_IDS.studySite,
              site: { ...mockedDbFullStudySite.site, id: TEST_IDS.site, name: 'Original Site' },
            }),
            createMockStudySite({
              id: 'existing-target-site',
              site: { ...mockedDbFullStudySite.site, id: TEST_IDS.site },
            }),
          ],
          emissionSources: [sourceEmissionSource],
        })

        setupSiteDuplicationMocks(study)
        setupIncrementalSiteCreationMocks()
        setupMockGetStudyByIdWithNewSites(study, [{ id: 'new-study-site-1', name: 'Original Site - Copie 1' }])

        const command = createDuplicateSiteCommand({
          targetSiteIds: ['existing-target-site'],
          newSitesCount: 1,
          fieldsToDuplicate: ['emissionSources', 'etp', 'ca', 'volunteerNumber', 'beneficiaryNumber'],
        })

        mockCreateEmissionSourcesWithReturn.mockResolvedValue([{ id: 'new-es-1' }, { id: 'new-es-2' }])

        const result = await duplicateSiteAndEmissionSources(command)

        expect(result).toEqual({ success: true, data: undefined })
        expect(mockCreateEmissionSourcesWithReturn).toHaveBeenCalledTimes(1)
        expect(mockCreateEmissionSourcesWithReturn).toHaveBeenCalledWith(
          expect.arrayContaining([
            expect.objectContaining({
              name: 'Source Emission',
              value: 100,
              validated: false,
            }),
          ]),
          mockTransaction,
        )
        expect(mockTransaction.studySite.create).toHaveBeenCalledTimes(1)
        expect(mockTransaction.studySite.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            etp: 1,
            ca: 2,
            volunteerNumber: 3,
            beneficiaryNumber: 4,
          }),
        })
      })

      it('should not duplicate fields that are not in the command', async () => {
        const sourceEmissionSource = createMockEmissionSource()

        const study = getMockeFullStudy({
          sites: [
            createMockStudySite({
              id: TEST_IDS.studySite,
              site: { ...mockedDbFullStudySite.site, id: TEST_IDS.site, name: 'Original Site' },
            }),
            createMockStudySite({
              id: 'existing-target-site',
              site: { ...mockedDbFullStudySite.site, id: TEST_IDS.site },
            }),
          ],
          emissionSources: [sourceEmissionSource],
        })

        setupSiteDuplicationMocks(study)
        setupIncrementalSiteCreationMocks()

        const newSiteData = createMockStudySite({
          id: 'new-study-site-1',
          site: { ...mockedDbFullStudySite.site, id: 'new-site-1', name: 'Original Site - Copie 1' },
          etp: 1,
          ca: 2,
          volunteerNumber: 3,
          beneficiaryNumber: 4,
        })

        mockGetStudyById.mockImplementation((studyId: string, _orgId?: string, tx?: unknown) => {
          if (tx) {
            return Promise.resolve({
              ...study,
              sites: [...study.sites, newSiteData],
            })
          }
          return Promise.resolve(study)
        })

        const command = createDuplicateSiteCommand({
          targetSiteIds: ['existing-target-site'],
          newSitesCount: 1,
        })

        const result = await duplicateSiteAndEmissionSources(command)

        expect(result).toEqual({ success: true, data: undefined })
        expect(mockTransaction.studySite.create).toHaveBeenCalledTimes(1)
        expect(mockTransaction.studySite.create).toHaveBeenCalledWith({
          data: expect.objectContaining({
            etp: 0,
            ca: 0,
            study: { connect: { id: TEST_IDS.sourceStudy } },
          }),
        })
        expect(mockTransaction.studySite.updateMany).toHaveBeenCalledTimes(0)
      })
    })
  })

  describe('changeStudyDates', () => {
    const studyId = 'study-id'
    const baseCommand = {
      studyId,
      startDate: '2025-01-01',
      endDate: '2025-12-31',
      realizationStartDate: null,
      realizationEndDate: null,
    }
    const mockedStudy = { id: studyId, startDate: new Date('2024-01-01'), organizationVersionId: 'org-version-id' }

    beforeEach(() => {
      jest.clearAllMocks()
      ;(authModule.dbActualizedAuth as jest.Mock).mockResolvedValue(mockedSession)
      mockGetStudyById.mockResolvedValue(mockedStudy)
      mockCanChangeDates.mockResolvedValue(true)
      mockGetTransitionPlanByStudyId.mockResolvedValue(null)
      mockGetTransitionPlansWhereStudyIsLinked.mockResolvedValue([])
    })

    it('should return an error if the study is linked in another transition plan at the same year', async () => {
      mockGetTransitionPlansWhereStudyIsLinked.mockResolvedValue([
        {
          transitionPlan: {
            study: { startDate: new Date('2025-01-01'), name: 'Parent Study' },
          },
        },
      ])

      const result = await changeStudyDates(baseCommand)

      expect(result).toEqual({ success: false, errorMessage: 'studyIsLinkedInTransitionPlan:Parent Study' })
    })

    it('should return an error if the study is linked in another transition plan with a lower year', async () => {
      mockGetTransitionPlansWhereStudyIsLinked.mockResolvedValue([
        {
          transitionPlan: {
            study: { startDate: new Date('2024-06-01'), name: 'Parent Study' },
          },
        },
      ])

      const result = await changeStudyDates(baseCommand)

      expect(result).toEqual({ success: false, errorMessage: 'studyIsLinkedInTransitionPlan:Parent Study' })
    })

    it('should allow the update if the study is linked in a transition plan with a strictly higher year', async () => {
      mockGetTransitionPlansWhereStudyIsLinked.mockResolvedValue([
        {
          transitionPlan: {
            study: { startDate: new Date('2026-01-01'), name: 'Parent Study' },
          },
        },
      ])

      const result = await changeStudyDates(baseCommand)

      expect(result.success).toBe(true)
    })

    it('should return an error if the study has a transition plan with linked studies after new year', async () => {
      mockGetTransitionPlanByStudyId.mockResolvedValue({ id: 'transition-plan-id' })
      mockGetLinkedAndExternalStudies.mockResolvedValue({
        success: true,
        data: {
          linkedStudies: [{ startDate: new Date('2025-06-01') }],
          externalStudies: [],
        },
      })

      const result = await changeStudyDates(baseCommand)

      expect(result).toEqual({ success: false, errorMessage: 'studyYearMustBeAfterLinkedStudies' })
    })

    it('should return an error if the study has a transition plan with external studies after new year', async () => {
      mockGetTransitionPlanByStudyId.mockResolvedValue({ id: 'transition-plan-id' })
      mockGetLinkedAndExternalStudies.mockResolvedValue({
        success: true,
        data: {
          linkedStudies: [],
          externalStudies: [{ date: new Date('2025-06-01') }],
        },
      })

      const result = await changeStudyDates(baseCommand)

      expect(result).toEqual({ success: false, errorMessage: 'studyYearMustBeAfterLinkedStudies' })
    })
  })
})
