import { getAccountById } from '@/db/account'
import { isCourseProfessor } from '@/db/courseSession'
import {
  createEmissionFactorWithParts,
  deleteEmissionFactorAndDependencies,
  getEmissionFactorById,
  getEmissionFactorImportVersionsBC,
  getEmissionFactorImportVersionsByIds,
  updateEmissionFactor,
} from '@/db/emissionFactors'
import { getDefaultStudyEmissionFactorVersions } from '@/db/study'
import { getLocale } from '@/i18n/locale'
import { auth, dbActualizedAuth } from '@/services/auth'
import { canCreateEmissionFactor } from '@/services/permissions/emissionFactorAccess'
import { getMockedAccount, getMockedDbActualizedAuth } from '@/tests/utils/models/user'
import { Environment, Import, Role, Unit } from '@abc-transitionbascarbone/common/db/enums'
import { Locale } from '@abc-transitionbascarbone/common/i18n/config'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { getServerSession } from 'next-auth'
import {
  canEditEmissionFactor,
  createEmissionFactorCommand,
  deleteEmissionFactor,
  getEmissionFactorImportVersions,
  updateEmissionFactorCommand,
} from './emissionFactor'
import { UpdateEmissionFactorCommand } from './emissionFactor.command'

jest.mock('@/db/account', () => ({ getAccountById: jest.fn() }))
jest.mock('@/db/courseSession', () => ({ isCourseProfessor: jest.fn() }))
jest.mock('@abc-transitionbascarbone/common/db/client', () => ({ prismaClient: {} }))
jest.mock('@/db/emissionFactors', () => ({
  createEmissionFactorWithParts: jest.fn(),
  getEmissionFactorById: jest.fn(),
  getEmissionFactorImportVersionsBC: jest.fn(),
  getEmissionFactorImportVersionsByIds: jest.fn(),
  deleteEmissionFactorAndDependencies: jest.fn(),
  updateEmissionFactor: jest.fn(),
}))
jest.mock('@/db/organization', () => ({}))
jest.mock('@/db/user', () => ({ getUserByEmailWithSensibleInformations: jest.fn() }))
jest.mock('@/db/study', () => ({ getDefaultStudyEmissionFactorVersions: jest.fn() }))
jest.mock('@/i18n/locale', () => ({ getLocale: jest.fn() }))
jest.mock('@/services/auth', () => ({ auth: jest.fn(), dbActualizedAuth: jest.fn() }))
jest.mock('@/services/permissions/emissionFactorAccess', () => ({ canCreateEmissionFactor: jest.fn() }))
jest.mock('@/services/permissions/study', () => ({}))
jest.mock('@/services/studyAccess', () => ({}))
jest.mock('@abc-transitionbascarbone/common/utils/serverResponse', () => ({
  logServerFunctionCall: jest.fn(),
}))
jest.mock('next-auth', () => ({ getServerSession: jest.fn() }))

const command: UpdateEmissionFactorCommand = {
  id: 'factor-id',
  name: 'Manual factor',
  unit: Unit.KG,
  isMonetary: false,
  source: 'Manual source',
  totalCo2: 1,
  reliability: 1,
  technicalRepresentativeness: 1,
  geographicRepresentativeness: 1,
  temporalRepresentativeness: 1,
  completeness: 1,
  parts: [],
  subPosts: {},
  base: null,
}

const session = getMockedDbActualizedAuth()
const account = {
  ...getMockedAccount(),
  organizationVersion: { organizationId: session.user.organizationId },
  user: { level: session.user.level },
}
const mockGetAccountById = getAccountById as jest.Mock
const mockGetEmissionFactorById = getEmissionFactorById as jest.Mock
const mockGetServerSession = getServerSession as jest.Mock

describe('emission factor catalogue for trainees', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(getLocale).mockResolvedValue(Locale.FR)
    jest.mocked(isCourseProfessor).mockResolvedValue(false)
    jest
      .mocked(getDefaultStudyEmissionFactorVersions)
      .mockResolvedValue([{ source: Import.BaseEmpreinte, importVersionId: 'allowed' }])
    jest.mocked(getEmissionFactorImportVersionsByIds).mockResolvedValue([])
  })

  it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
    'limits the version filters to the configured versions in %s',
    async (environment) => {
      jest.mocked(auth).mockResolvedValue({ ...session, user: { ...session.user, environment } })

      await getEmissionFactorImportVersions()
      expect(getDefaultStudyEmissionFactorVersions).toHaveBeenCalledWith(environment, true)
      expect(getEmissionFactorImportVersionsByIds).toHaveBeenCalledWith(['allowed'])
    },
  )

  it.each([
    [Environment.COURSE_BC, true],
    [Environment.COURSE_TILT, true],
    [Environment.BC, false],
  ])('preserves catalogue access for environment %s and professor status %s', async (environment, professor) => {
    jest.mocked(auth).mockResolvedValue({ ...session, user: { ...session.user, environment } })
    jest.mocked(isCourseProfessor).mockResolvedValue(professor)
    jest.mocked(getEmissionFactorImportVersionsBC).mockResolvedValue([])

    await getEmissionFactorImportVersions()
    expect(getEmissionFactorImportVersionsBC).toHaveBeenCalled()
    expect(getDefaultStudyEmissionFactorVersions).not.toHaveBeenCalled()
  })

  it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
    'gives super admins the full catalogue in %s, including archived versions when requested',
    async (environment) => {
      jest.mocked(auth).mockResolvedValue({
        ...session,
        user: { ...session.user, environment, role: Role.SUPER_ADMIN },
      })
      jest.mocked(getEmissionFactorImportVersionsBC).mockResolvedValue([])

      expect(await getEmissionFactorImportVersions()).toEqual({ success: true, data: [] })
      expect(await getEmissionFactorImportVersions(true)).toEqual({ success: true, data: [] })
      expect(getEmissionFactorImportVersionsBC).toHaveBeenNthCalledWith(1, false)
      expect(getEmissionFactorImportVersionsBC).toHaveBeenNthCalledWith(2, true)
      expect(isCourseProfessor).not.toHaveBeenCalled()
      expect(getDefaultStudyEmissionFactorVersions).not.toHaveBeenCalled()
    },
  )

  it('reports an error when the configured defaults are missing', async () => {
    jest.mocked(auth).mockResolvedValue({
      ...session,
      user: { ...session.user, environment: Environment.COURSE_BC },
    })
    jest
      .mocked(getDefaultStudyEmissionFactorVersions)
      .mockRejectedValue(new Error('missingDefaultEmissionFactorVersions'))

    expect(await getEmissionFactorImportVersions()).toEqual({
      success: false,
      errorMessage: 'missingDefaultEmissionFactorVersions',
    })
    expect(getEmissionFactorImportVersionsByIds).not.toHaveBeenCalled()
  })
})

describe('create emission factor permissions', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(auth).mockResolvedValue(session)
    mockGetAccountById.mockResolvedValue(account)
    jest.mocked(getLocale).mockResolvedValue(Locale.FR)
  })

  it.each([true, false])('creates a factor only when permission is granted: %s', async (allowed) => {
    jest.mocked(canCreateEmissionFactor).mockResolvedValue(allowed)

    await expect(createEmissionFactorCommand(command)).resolves.toEqual(
      allowed ? { success: true, data: undefined } : { success: false, errorMessage: NOT_AUTHORIZED },
    )
    expect(canCreateEmissionFactor).toHaveBeenCalledWith({ ...account, accountId: account.id })
    expect(createEmissionFactorWithParts).toHaveBeenCalledTimes(allowed ? 1 : 0)
  })
})

describe.each([
  ['check edit permission', () => canEditEmissionFactor(command.id)],
  ['delete', () => deleteEmissionFactor(command.id)],
  ['update', () => updateEmissionFactorCommand(command)],
] as const)('%s emission factor permissions', (action, execute) => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(auth).mockResolvedValue(session)
    jest.mocked(dbActualizedAuth).mockResolvedValue(session)
    mockGetAccountById.mockResolvedValue(account)
    mockGetEmissionFactorById.mockResolvedValue({
      id: command.id,
      organizationId: session.user.organizationId,
      importedFrom: Import.Manual,
    })
    jest.mocked(getLocale).mockResolvedValue(Locale.FR)
    jest.mocked(canCreateEmissionFactor).mockResolvedValue(true)
  })

  it('allows an authorized account to mutate its own organization factor', async () => {
    await expect(execute()).resolves.toEqual(
      action === 'check edit permission' ? true : { success: true, data: undefined },
    )
    expect(canCreateEmissionFactor).toHaveBeenCalledWith(session.user)
    if (action === 'delete') {
      expect(deleteEmissionFactorAndDependencies).toHaveBeenCalledWith(command.id)
    } else if (action === 'update') {
      expect(updateEmissionFactor).toHaveBeenCalledWith(session, Locale.FR, command)
    }
  })

  it('allows an authorized account when the stored session organization ID is stale', async () => {
    const { dbActualizedAuth: actualDbActualizedAuth } = jest.requireActual<typeof import('../auth')>('../auth')
    jest.mocked(dbActualizedAuth).mockImplementation(actualDbActualizedAuth)
    mockGetServerSession.mockResolvedValue({
      ...session,
      user: { ...session.user, organizationId: 'stale-organization' },
    })

    await expect(execute()).resolves.toEqual(
      action === 'check edit permission' ? true : { success: true, data: undefined },
    )
  })

  it('denies a session with no organization ID', async () => {
    jest.mocked(dbActualizedAuth).mockResolvedValue({
      ...session,
      user: {
        ...session.user,
        organizationId: null,
      },
    })

    await expect(execute()).resolves.toEqual(
      action === 'check edit permission' ? false : { success: false, errorMessage: NOT_AUTHORIZED },
    )
    expect(deleteEmissionFactorAndDependencies).not.toHaveBeenCalled()
    expect(updateEmissionFactor).not.toHaveBeenCalled()
  })

  it.each([null, session.user.organizationId])('denies a factor with no organization ID for session %s', async (id) => {
    mockGetEmissionFactorById.mockResolvedValue({ id: command.id, organizationId: null })
    jest.mocked(dbActualizedAuth).mockResolvedValue({
      ...session,
      user: { ...session.user, organizationId: id },
    })

    await expect(execute()).resolves.toEqual(
      action === 'check edit permission' ? false : { success: false, errorMessage: NOT_AUTHORIZED },
    )
    expect(deleteEmissionFactorAndDependencies).not.toHaveBeenCalled()
    expect(updateEmissionFactor).not.toHaveBeenCalled()
  })

  it('denies accounts without creation rights', async () => {
    jest.mocked(canCreateEmissionFactor).mockResolvedValue(false)

    await expect(execute()).resolves.toEqual(
      action === 'check edit permission' ? false : { success: false, errorMessage: NOT_AUTHORIZED },
    )
    expect(deleteEmissionFactorAndDependencies).not.toHaveBeenCalled()
    expect(updateEmissionFactor).not.toHaveBeenCalled()
  })

  it('denies a factor from another organization even with creation rights', async () => {
    mockGetEmissionFactorById.mockResolvedValue({
      id: command.id,
      organizationId: 'another-organization',
    })

    await expect(execute()).resolves.toEqual(
      action === 'check edit permission' ? false : { success: false, errorMessage: NOT_AUTHORIZED },
    )
    expect(deleteEmissionFactorAndDependencies).not.toHaveBeenCalled()
    expect(updateEmissionFactor).not.toHaveBeenCalled()
  })

  it('denies missing factors', async () => {
    jest.mocked(getEmissionFactorById).mockResolvedValue(null)

    await expect(execute()).resolves.toEqual(
      action === 'check edit permission' ? false : { success: false, errorMessage: NOT_AUTHORIZED },
    )
    expect(deleteEmissionFactorAndDependencies).not.toHaveBeenCalled()
    expect(updateEmissionFactor).not.toHaveBeenCalled()
  })

  it('denies unauthenticated requests', async () => {
    jest.mocked(auth).mockResolvedValue(null)
    jest.mocked(dbActualizedAuth).mockResolvedValue(null)

    await expect(execute()).resolves.toEqual(
      action === 'check edit permission' ? false : { success: false, errorMessage: NOT_AUTHORIZED },
    )
    expect(deleteEmissionFactorAndDependencies).not.toHaveBeenCalled()
    expect(updateEmissionFactor).not.toHaveBeenCalled()
  })
})
