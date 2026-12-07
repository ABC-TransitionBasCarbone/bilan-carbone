import { DeactivatableFeature, Environment, Level, Role, UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import { expect } from '@jest/globals'

import {
  addAccount,
  changeAccountRole,
  getAccountByEmailAndEnvironment,
  getAccountByEmailAndOrganizationVersionId,
  getAccountById,
  getAccountFromUserOrganization,
  getAccountsFromOrganization,
  getAccountsFromOrganizationForActivation,
  removeOtherAccountActivation,
} from '@/db/account'
import { findCncByCncCode } from '@/db/cnc'
import {
  createOrganizationWithVersion,
  getOrganizationVersionByOrganizationIdAndEnvironment,
  getOrganizationVersionForRightsCheck,
  getRawOrganizationBySiret,
  getRawOrganizationBySiteCNC,
} from '@/db/organization'
import { addSite } from '@/db/site'
import {
  addUser,
  getUserByEmail,
  organizationVersionActiveAccountsCount,
  updateAccount,
  updateUserPasswordForEmail,
  validateUser,
} from '@/db/user'
import {
  NOT_ASSOCIATION_SIRET,
  ORGANIZATION_ACTIVATION_IN_PROGRESS,
  REQUEST_SENT,
  UNKNOWN_SIRET_OR_CNC,
} from '@/services/permissions/check'
import { mockedOrganizationVersionId } from '@/tests/utils/models/organization'
import { getMockedDbActualizedAuth, mockedAccountId } from '@/tests/utils/models/user'
import type { Prisma } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import {
  sendAccountActivatedEmail,
  sendActivationEmail,
  sendActivationRequest,
  sendAddedActiveUserEmail,
  sendNewUserEmail,
} from '@abc-transitionbascarbone/common/services/email/email'
import { EMAIL_SENT, NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import * as commonUserServerFunctions from '@abc-transitionbascarbone/common/services/serverFunctions/user'
import { mockedOrganizationId } from '@abc-transitionbascarbone/common/services/tests/models/organization'
import { mockedUserId } from '@abc-transitionbascarbone/common/services/tests/models/user'
import { DAY, TIME_IN_MS } from '@abc-transitionbascarbone/common/utils'
import jwt from 'jsonwebtoken'
import { getCompanyName, getValidAssociationNameBySiret } from '../associationApi'
import { dbActualizedAuth } from '../auth'
import * as userPermissions from '../permissions/user'
import { getDeactivableFeatureRestrictions } from './deactivableFeatures'
import {
  activateEmail,
  activateEmailForCourse,
  checkCourseActivation,
  signUpWithSiretOrCNC,
  validateMember,
} from './user'

// TODO: ESM module issue with Jest. Remove these mocks when moving to Vitest
jest.mock('../file', () => ({ download: jest.fn() }))
jest.mock('uuid', () => ({ v4: jest.fn() }))
jest.mock('next-intl/server', () => ({
  getTranslations: jest.fn(() => (key: string) => key),
}))

jest.mock('@/services/auth', () => ({
  auth: jest.fn(),
  dbActualizedAuth: jest.fn(),
}))

jest.mock('@/services/checklist', () => ({}))
jest.mock('@/db/account')
jest.mock('@/db/cnc')
jest.mock('@/db/deactivableFeatures')
jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: {
    $transaction: jest.fn((callback) =>
      callback({
        account: {
          findUnique: jest.fn().mockResolvedValue({ organizationVersionId: 'mocked-organization-version-id' }),
        },
      }),
    ),
    courseSession: { findFirst: jest.fn() },
  },
}))
jest.mock('@/db/organization')
jest.mock('@/db/site')
jest.mock('@/db/study', () => ({}))
jest.mock('@/db/user')
jest.mock('@/services/associationApi')
jest.mock('../permissions/user', () => {
  const originalModule = jest.requireActual('../permissions/user')
  return {
    ...originalModule,
    canAddMember: jest.fn(originalModule.canAddMember),
    canChangeRole: jest.fn(originalModule.canChangeRole),
  }
})
jest.mock('@abc-transitionbascarbone/common/db/db')
jest.mock('@abc-transitionbascarbone/common/services/serverFunctions/user', () => {
  const originalModule = jest.requireActual('@abc-transitionbascarbone/common/services/serverFunctions/user')
  return {
    ...originalModule,
    updateUserResetToken: jest.fn(originalModule.updateUserResetToken),
  }
})
jest.mock('@abc-transitionbascarbone/common/services/email/email', () => ({
  sendAccountActivatedEmail: jest.fn(),
  sendAddedActiveUserEmail: jest.fn(),
  sendActivationEmail: jest.fn(),
  sendActivationRequest: jest.fn(),
  sendNewUserEmail: jest.fn(),
}))
jest.mock('./deactivableFeatures')

jest.mock('./user', () => {
  const originalModule = jest.requireActual('./user')
  return {
    ...originalModule,
    activateEmail: jest.fn(),
  }
})

const mockGetDeactivableFeatureRestrictions = getDeactivableFeatureRestrictions as jest.Mock
const mockDbActualizedAuth = dbActualizedAuth as jest.Mock
const mockCanAddMember = userPermissions.canAddMember as jest.Mock
const mockCanChangeRole = userPermissions.canChangeRole as jest.Mock
const mockUpdateUserResetToken = commonUserServerFunctions.updateUserResetToken as jest.Mock
const mockGetAccountByEmailAndOrganizationVersionId = getAccountByEmailAndOrganizationVersionId as jest.Mock
const mockGetAccountByEmailAndEnvironment = getAccountByEmailAndEnvironment as jest.Mock
const mockGetUserByEmail = getUserByEmail as jest.Mock
const mockAddUser = addUser as jest.Mock
const mockAddAccount = addAccount as jest.Mock
const mockUpdateAccount = updateAccount as jest.Mock
const mockChangeAccountRole = changeAccountRole as jest.Mock
const mockGetAccountById = getAccountById as jest.Mock
const mockGetAccountsFromOrganization = getAccountsFromOrganization as jest.Mock
const mockGetAccountsFromOrganizationForActivation = getAccountsFromOrganizationForActivation as jest.Mock
const mockGetAccountFromUserOrganization = getAccountFromUserOrganization as jest.Mock
const mockRemoveOtherAccountActivation = removeOtherAccountActivation as jest.Mock
const mockValidateUser = validateUser as jest.Mock
const mockFindCncByCncCode = findCncByCncCode as jest.Mock
const mockGetRawOrganizationBySiteCNC = getRawOrganizationBySiteCNC as jest.Mock
const mockGetOrganizationVersionByOrganizationIdAndEnvironment =
  getOrganizationVersionByOrganizationIdAndEnvironment as jest.Mock
const mockCreateOrganizationWithVersion = createOrganizationWithVersion as jest.Mock
const mockAddSite = addSite as jest.Mock
const mockGetRawOrganizationBySiret = getRawOrganizationBySiret as jest.Mock
const mockGetValidAssociationNameBySiret = getValidAssociationNameBySiret as jest.Mock
const mockGetCompanyName = getCompanyName as jest.Mock
const mockSendActivationEmail = sendActivationEmail as jest.Mock
const mockSendActivationRequest = sendActivationRequest as jest.Mock
const mockSendAccountActivatedEmail = sendAccountActivatedEmail as jest.Mock
const mockSendAddedActiveUserEmail = sendAddedActiveUserEmail as jest.Mock
const mockSendNewUserEmail = sendNewUserEmail as jest.Mock
const mockGetOrganizationVersionForRightsCheck = getOrganizationVersionForRightsCheck as jest.Mock
const mockOrganizationVersionActiveAccountsCount = organizationVersionActiveAccountsCount as jest.Mock
const mockActivateEmail = activateEmail as jest.Mock
const actualActivateEmail = jest.requireActual('./user').activateEmail as typeof activateEmail
const courseActivationSessionSelect = {
  id: true,
} satisfies Prisma.CourseSessionSelect
type CourseActivationSession = Prisma.CourseSessionGetPayload<{ select: typeof courseActivationSessionSelect }>
type CourseActivationSessionArgs = {
  where: Prisma.CourseSessionWhereInput
  select: typeof courseActivationSessionSelect
}
const mockFindCourseSession = prismaClient.courseSession.findFirst as unknown as jest.Mock<
  Promise<CourseActivationSession | null>,
  [CourseActivationSessionArgs]
>
const actualActivateEmailForCourse = jest.requireActual('./user')
  .activateEmailForCourse as typeof activateEmailForCourse
const mockUpdateUserPasswordForEmail = updateUserPasswordForEmail as jest.Mock

const testEmail = 'test@example.com'
const testSiret = '12345678901234'
const testCNC = 'CNC123'

beforeEach(() => {
  process.env.NEXTAUTH_SECRET = 'test-secret'
})

const createCourseActivationSession = (): CourseActivationSession => ({ id: 'course-session-id' })

const mockCourseActivationDependencies = () => {
  mockGetUserByEmail.mockResolvedValue({
    id: mockedUserId,
    email: testEmail,
    accounts: [{ id: mockedAccountId, environment: Environment.COURSE_BC }],
  })
  mockGetAccountById.mockResolvedValue({
    id: mockedAccountId,
    organizationVersionId: mockedOrganizationVersionId,
    status: UserStatus.IMPORTED,
  })
  mockGetOrganizationVersionForRightsCheck.mockResolvedValue({
    id: mockedOrganizationVersionId,
    activatedLicence: [],
  })
  mockOrganizationVersionActiveAccountsCount.mockResolvedValue(0)
  mockFindCourseSession.mockResolvedValue(createCourseActivationSession())
}

describe('signUpWithSiretOrCNC', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGetDeactivableFeatureRestrictions.mockResolvedValue({ active: false })
    mockGetAccountsFromOrganization.mockResolvedValue([])
    mockGetAccountsFromOrganizationForActivation.mockResolvedValue([])
    mockRemoveOtherAccountActivation.mockResolvedValue(true)
    mockActivateEmail.mockResolvedValue({ success: true, data: EMAIL_SENT })
  })

  describe('Feature deactivation checks', () => {
    it('returns NOT_AUTHORIZED when creation is deactivated for environment', async () => {
      mockGetDeactivableFeatureRestrictions.mockResolvedValue({
        active: true,
        deactivatedEnvironments: [Environment.TILT],
      })

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.TILT)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.errorMessage).toBe(NOT_AUTHORIZED)
      }
      expect(mockGetDeactivableFeatureRestrictions).toHaveBeenCalledWith(DeactivatableFeature.Creation)
    })

    it('allows signup when creation is not deactivated', async () => {
      mockGetDeactivableFeatureRestrictions.mockResolvedValue({
        active: false,
      })
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        accounts: [{ id: mockedAccountId }],
      })
      mockGetRawOrganizationBySiret.mockResolvedValue(null)
      mockGetValidAssociationNameBySiret.mockResolvedValue('Test Association')
      mockCreateOrganizationWithVersion.mockResolvedValue({ id: mockedOrganizationVersionId })
      mockValidateUser.mockResolvedValue(undefined)

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.TILT)

      expect(result).toEqual({ success: true, data: EMAIL_SENT })
    })
  })

  describe('checkCourseActivation', () => {
    beforeEach(() => {
      jest.clearAllMocks()
      mockCourseActivationDependencies()
    })

    it('identifies a trainee using the trainee code', async () => {
      const result = await checkCourseActivation(' TEST@EXAMPLE.COM ', ' 123456 ', Environment.COURSE_BC)

      expect(result.success).toBe(true)
      expect(mockGetUserByEmail).toHaveBeenCalledWith(testEmail)
      expect(mockFindCourseSession).toHaveBeenCalledWith({
        where: {
          environment: Environment.COURSE_BC,
          code: '123456',
          OR: [
            {
              traineeOrganizations: {
                some: {
                  organizationVersion: { userAccounts: { some: { user: { email: testEmail } } } },
                },
              },
            },
            {
              professorOrganization: { userAccounts: { some: { user: { email: testEmail } } } },
            },
          ],
        },
        select: courseActivationSessionSelect,
      })
    })

    it('accepts a professor code', async () => {
      const result = await checkCourseActivation(testEmail, ' 654321 ', Environment.COURSE_BC)

      expect(result.success).toBe(true)
      expect(mockFindCourseSession).toHaveBeenCalledWith({
        where: {
          environment: Environment.COURSE_BC,
          code: '654321',
          OR: [
            {
              traineeOrganizations: {
                some: {
                  organizationVersion: { userAccounts: { some: { user: { email: testEmail } } } },
                },
              },
            },
            {
              professorOrganization: { userAccounts: { some: { user: { email: testEmail } } } },
            },
          ],
        },
        select: courseActivationSessionSelect,
      })
    })

    it('rejects non-course environments', async () => {
      const result = await checkCourseActivation(testEmail, '123456', Environment.BC)

      expect(result).toMatchObject({ success: false, errorMessage: NOT_AUTHORIZED })
      expect(mockGetUserByEmail).not.toHaveBeenCalled()
    })

    it('rejects an account that is already active', async () => {
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        status: UserStatus.ACTIVE,
      })

      const result = await checkCourseActivation(testEmail, '123456', Environment.COURSE_BC)

      expect(result).toMatchObject({ success: false, errorMessage: NOT_AUTHORIZED })
      expect(mockFindCourseSession).not.toHaveBeenCalled()
    })

    it('rejects activation when the organization already has an active account', async () => {
      mockOrganizationVersionActiveAccountsCount.mockResolvedValue(1)

      const result = await checkCourseActivation(testEmail, '123456', Environment.COURSE_BC)

      expect(result).toMatchObject({ success: false, errorMessage: NOT_AUTHORIZED })
      expect(mockFindCourseSession).not.toHaveBeenCalled()
    })

    it('rejects a code that does not match a course session', async () => {
      mockFindCourseSession.mockResolvedValue(null)

      const result = await checkCourseActivation(testEmail, 'invalid-code', Environment.COURSE_BC)

      expect(result).toMatchObject({ success: false, errorMessage: NOT_AUTHORIZED })
    })
  })

  describe('activateEmailForCourse', () => {
    beforeEach(() => {
      jest.clearAllMocks()
      mockCourseActivationDependencies()
    })

    afterEach(() => {
      jest.restoreAllMocks()
    })

    it('accepts an email and session code associated with a course session', async () => {
      const result = await actualActivateEmailForCourse(
        ' TEST@EXAMPLE.COM ',
        ' 123456 ',
        'Password-123',
        Environment.COURSE_BC,
      )

      expect(result.success).toBe(true)
      expect(mockGetUserByEmail).toHaveBeenCalledWith(testEmail)
      expect(mockFindCourseSession).toHaveBeenCalledWith({
        where: {
          environment: Environment.COURSE_BC,
          code: '123456',
          OR: [
            {
              traineeOrganizations: {
                some: {
                  organizationVersion: { userAccounts: { some: { user: { email: testEmail } } } },
                },
              },
            },
            {
              professorOrganization: { userAccounts: { some: { user: { email: testEmail } } } },
            },
          ],
        },
        select: courseActivationSessionSelect,
      })
      expect(prismaClient.$transaction).toHaveBeenCalledTimes(1)
      expect(mockValidateUser).toHaveBeenCalledWith(mockedAccountId, expect.anything())
      expect(mockUpdateUserPasswordForEmail).toHaveBeenCalledWith(
        testEmail,
        'Password-123',
        Environment.COURSE_BC,
        expect.anything(),
      )
      expect(mockUpdateUserPasswordForEmail.mock.calls[0][3]).toBe(mockValidateUser.mock.calls[0][1])
      expect(mockSendAccountActivatedEmail).toHaveBeenCalledWith(testEmail, Environment.COURSE_BC)
    })

    it('activates a course account for an existing user without changing their password', async () => {
      mockGetUserByEmail.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [
          { id: mockedAccountId, environment: Environment.COURSE_BC, status: UserStatus.IMPORTED },
          { id: 'bc-account-id', environment: Environment.BC, status: UserStatus.ACTIVE },
        ],
      })

      const result = await actualActivateEmailForCourse(testEmail, '123456', undefined, Environment.COURSE_BC)

      expect(result.success).toBe(true)
      expect(mockValidateUser).toHaveBeenCalledWith(mockedAccountId, expect.anything())
      expect(mockUpdateUserPasswordForEmail).not.toHaveBeenCalled()
      expect(mockUpdateAccount).toHaveBeenCalledWith(
        mockedAccountId,
        { role: Role.ADMIN, status: UserStatus.ACTIVE },
        {},
        expect.anything(),
      )
      expect(mockSendAccountActivatedEmail).toHaveBeenCalledWith(testEmail, Environment.COURSE_BC, {
        environments: [Environment.BC],
        userName: 'Test User',
      })
    })

    it('requires a password when the user has no active account in another environment', async () => {
      const result = await actualActivateEmailForCourse(testEmail, '123456', undefined, Environment.COURSE_BC)

      expect(result).toEqual({ success: false, errorMessage: 'Password invalid' })
      expect(mockValidateUser).not.toHaveBeenCalled()
      expect(mockUpdateUserPasswordForEmail).not.toHaveBeenCalled()
      expect(mockSendAccountActivatedEmail).not.toHaveBeenCalled()
    })

    it('succeeds and logs the error when the confirmation email cannot be sent', async () => {
      const error = new Error('Email delivery failed')
      mockSendAccountActivatedEmail.mockRejectedValueOnce(error)
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})

      const result = await actualActivateEmailForCourse(testEmail, '123456', 'Password-123', Environment.COURSE_BC)

      expect(result).toEqual({ success: true, data: undefined })
      expect(mockValidateUser).toHaveBeenCalledWith(mockedAccountId, expect.anything())
      expect(mockUpdateUserPasswordForEmail).toHaveBeenCalledWith(
        testEmail,
        'Password-123',
        Environment.COURSE_BC,
        expect.anything(),
      )
      expect(consoleError).toHaveBeenCalledWith('activateEmailForCourse: failed to send account activation email', {
        userId: mockedUserId,
        accountId: mockedAccountId,
        environment: Environment.COURSE_BC,
        error,
      })
    })

    it('returns an error without sending an email when the activation transaction fails', async () => {
      jest.spyOn(prismaClient, '$transaction').mockRejectedValueOnce(new Error('Activation failed'))

      const result = await actualActivateEmailForCourse(testEmail, '123456', 'Password-123', Environment.COURSE_BC)

      expect(result).toEqual({ success: false, errorMessage: 'Activation failed' })
      expect(mockSendAccountActivatedEmail).not.toHaveBeenCalled()
    })

    it('rejects an email and session code that are not associated with a course session', async () => {
      mockFindCourseSession.mockResolvedValue(null)

      const result = await actualActivateEmailForCourse(
        testEmail,
        'invalid-code',
        'Password-123',
        Environment.COURSE_BC,
      )

      expect(result).toMatchObject({
        success: false,
        errorMessage: NOT_AUTHORIZED,
      })
      expect(mockUpdateUserPasswordForEmail).not.toHaveBeenCalled()
      expect(mockSendAccountActivatedEmail).not.toHaveBeenCalled()
    })
  })

  describe('activateEmail', () => {
    beforeEach(() => {
      jest.clearAllMocks()
      jest.useFakeTimers({ now: new Date('2026-10-15T12:00:00.000Z') })
    })

    afterEach(() => {
      jest.useRealTimers()
    })

    it('rejects activation if the account is detached before the transaction', async () => {
      mockGetUserByEmail.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId, environment: Environment.CUT, status: UserStatus.IMPORTED }],
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        status: UserStatus.IMPORTED,
        role: Role.COLLABORATOR,
        user: { id: mockedUserId, email: testEmail, firstName: 'Test', lastName: 'User' },
      })
      mockGetOrganizationVersionForRightsCheck.mockResolvedValue({
        id: mockedOrganizationVersionId,
        activatedLicence: [1],
      })
      mockOrganizationVersionActiveAccountsCount.mockResolvedValue(0)
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
      const transactionAccountFindUnique = jest.fn().mockResolvedValue({ organizationVersionId: null })
      const mockTransaction = prismaClient.$transaction as jest.Mock
      mockTransaction.mockImplementationOnce((callback) =>
        callback({ account: { findUnique: transactionAccountFindUnique } }),
      )

      const result = await actualActivateEmail(testEmail, Environment.CUT)

      expect(result).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
      expect(mockValidateUser).not.toHaveBeenCalled()
      expect(mockUpdateAccount).not.toHaveBeenCalled()
      expect(consoleError).toHaveBeenCalledWith('activateEmail: account has no organization version in transaction', {
        accountId: mockedAccountId,
        environment: Environment.CUT,
        userId: mockedUserId,
      })
      consoleError.mockRestore()
    })

    it.each([
      [Environment.BC, undefined],
      [Environment.BC, Level.Advanced],
      [Environment.TILT, undefined],
      [Environment.TILT, Level.Advanced],
      [Environment.CUT, undefined],
      [Environment.CLICKSON, undefined],
      [Environment.MIP, undefined],
    ])('does not assign an organization role during %s email activation', async (environment, level) => {
      mockGetUserByEmail.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId, environment, status: UserStatus.IMPORTED }],
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        status: UserStatus.IMPORTED,
        role: Role.COLLABORATOR,
        user: {
          id: mockedUserId,
          email: testEmail,
          firstName: 'Test',
          lastName: 'User',
          level,
        },
      })
      mockGetOrganizationVersionForRightsCheck.mockResolvedValue({
        id: mockedOrganizationVersionId,
        activatedLicence: [1],
      })
      mockOrganizationVersionActiveAccountsCount.mockResolvedValue(0)
      mockGetAccountsFromOrganizationForActivation.mockResolvedValue([])
      mockValidateUser.mockResolvedValue(undefined)

      const beforeActivation = Math.round(Date.now() / TIME_IN_MS)
      const result = await actualActivateEmail(testEmail, environment)

      expect(result.success).toBe(true)
      expect(mockUpdateAccount).toHaveBeenCalledWith(
        mockedAccountId,
        expect.objectContaining({ activationRequestedAt: expect.any(Date) }),
        undefined,
        expect.anything(),
      )
      expect(mockUpdateAccount.mock.calls[0][1]).not.toHaveProperty('role')
      const token = mockSendActivationEmail.mock.calls[0][1]
      const payload = jwt.verify(token, process.env.NEXTAUTH_SECRET as string)
      expect(typeof payload).toBe('object')
      if (typeof payload === 'string' || payload.exp === undefined) {
        throw new Error('Activation token has no expiration')
      }
      const expiresAt = payload.exp
      expect(expiresAt).toBeGreaterThanOrEqual(beforeActivation + DAY)
      expect(expiresAt).toBeLessThanOrEqual(Math.round(Date.now() / TIME_IN_MS) + DAY)
      expect(() =>
        jwt.verify(token, process.env.NEXTAUTH_SECRET as string, { clockTimestamp: expiresAt - 1 }),
      ).not.toThrow()
      expect(() => jwt.verify(token, process.env.NEXTAUTH_SECRET as string, { clockTimestamp: expiresAt })).toThrow(
        jwt.TokenExpiredError,
      )
    })

    it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
      'rejects standard email activation for %s without side effects',
      async (environment) => {
        const result = await actualActivateEmail(testEmail, environment)

        expect(result).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
        expect(mockGetUserByEmail).not.toHaveBeenCalled()
        expect(prismaClient.$transaction).not.toHaveBeenCalled()
        expect(mockValidateUser).not.toHaveBeenCalled()
        expect(mockUpdateAccount).not.toHaveBeenCalled()
        expect(mockSendActivationEmail).not.toHaveBeenCalled()
        expect(mockSendActivationRequest).not.toHaveBeenCalled()
      },
    )

    it('rejects activation when active organization members have no active approver', async () => {
      mockGetUserByEmail.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId, environment: Environment.BC, status: UserStatus.IMPORTED }],
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        organizationVersion: { environment: Environment.BC, organizationId: mockedOrganizationId },
        status: UserStatus.IMPORTED,
        role: Role.DEFAULT,
        user: { id: mockedUserId, email: testEmail, firstName: 'Test', lastName: 'User' },
      })
      mockGetOrganizationVersionForRightsCheck.mockResolvedValue({
        id: mockedOrganizationVersionId,
        activatedLicence: [1],
      })
      mockOrganizationVersionActiveAccountsCount.mockResolvedValue(1)
      mockGetAccountFromUserOrganization.mockResolvedValue([
        { role: Role.COLLABORATOR, status: UserStatus.ACTIVE, user: { email: 'member@example.com' } },
      ])

      const result = await actualActivateEmail(testEmail, Environment.BC)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.errorMessage).toBe(NOT_AUTHORIZED)
      }
      expect(mockSendActivationRequest).not.toHaveBeenCalled()
      expect(mockUpdateAccount).not.toHaveBeenCalled()
    })

    it('sends activation requests to active managers when the organization has active accounts', async () => {
      mockGetUserByEmail.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId, environment: Environment.BC, status: UserStatus.IMPORTED }],
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        organizationVersion: { environment: Environment.BC, organizationId: mockedOrganizationId },
        status: UserStatus.IMPORTED,
        role: Role.DEFAULT,
        user: { id: mockedUserId, email: testEmail, firstName: 'Test', lastName: 'User' },
      })
      mockGetOrganizationVersionForRightsCheck.mockResolvedValue({
        id: mockedOrganizationVersionId,
        activatedLicence: [1],
      })
      mockOrganizationVersionActiveAccountsCount.mockResolvedValue(1)
      mockGetAccountFromUserOrganization.mockResolvedValue([
        {
          role: Role.GESTIONNAIRE,
          status: UserStatus.ACTIVE,
          user: { email: 'manager@example.com' },
        },
      ])
      const result = await actualActivateEmail(testEmail, Environment.BC)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe(REQUEST_SENT)
      }
      expect(mockSendActivationRequest).toHaveBeenCalledWith(['manager@example.com'], testEmail, 'Test User')
      expect(mockUpdateAccount).toHaveBeenCalledWith(mockedAccountId, {
        status: UserStatus.PENDING_REQUEST,
        activationRequestedAt: null,
      })
    })

    it.each([0, DAY * TIME_IN_MS - 1])('blocks self activation when the reservation is %s ms old', async (age) => {
      mockGetUserByEmail.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId, environment: Environment.CUT, status: UserStatus.PENDING_REQUEST }],
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        status: UserStatus.PENDING_REQUEST,
        role: Role.DEFAULT,
        user: {
          id: mockedUserId,
          email: testEmail,
          firstName: 'Test',
          lastName: 'User',
        },
      })
      mockGetOrganizationVersionForRightsCheck.mockResolvedValue({
        id: mockedOrganizationVersionId,
        activatedLicence: [1],
      })
      mockOrganizationVersionActiveAccountsCount.mockResolvedValue(0)
      mockGetAccountsFromOrganizationForActivation.mockResolvedValue([
        {
          id: 'reserved-account-id',
          role: Role.GESTIONNAIRE,
          status: UserStatus.VALIDATED,
          activationRequestedAt: new Date(Date.now() - age),
          user: { email: 'reserved@example.com', firstName: 'Reserved', lastName: 'User' },
        },
      ])

      const result = await actualActivateEmail(testEmail, Environment.CUT)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.errorMessage).toBe(ORGANIZATION_ACTIVATION_IN_PROGRESS)
      }
      expect(mockValidateUser).not.toHaveBeenCalled()
      expect(mockUpdateAccount).not.toHaveBeenCalled()
    })

    it.each([DAY * TIME_IN_MS, 2 * DAY * TIME_IN_MS])('hands off an expired reservation at %s ms', async (age) => {
      mockGetUserByEmail.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId, environment: Environment.CUT, status: UserStatus.PENDING_REQUEST }],
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        status: UserStatus.PENDING_REQUEST,
        role: Role.DEFAULT,
        user: {
          id: mockedUserId,
          email: testEmail,
          firstName: 'Test',
          lastName: 'User',
        },
      })
      mockGetOrganizationVersionForRightsCheck.mockResolvedValue({
        id: mockedOrganizationVersionId,
        activatedLicence: [1],
      })
      mockOrganizationVersionActiveAccountsCount.mockResolvedValue(0)
      const expiredAccount = {
        id: 'expired-account-id',
        role: Role.GESTIONNAIRE,
        status: UserStatus.VALIDATED,
        activationRequestedAt: new Date(Date.now() - age),
        user: { email: 'expired@example.com', firstName: 'Expired', lastName: 'User' },
      }
      mockGetAccountsFromOrganizationForActivation.mockResolvedValue([expiredAccount])
      mockRemoveOtherAccountActivation.mockResolvedValue(true)
      mockValidateUser.mockResolvedValue(undefined)

      const result = await actualActivateEmail(testEmail, Environment.CUT)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe(EMAIL_SENT)
      }
      expect(mockRemoveOtherAccountActivation).toHaveBeenCalledWith(
        { id: mockedAccountId, organizationVersionId: mockedOrganizationVersionId },
        expiredAccount,
        expect.anything(),
      )
      expect(mockUpdateAccount).toHaveBeenCalledWith(
        mockedAccountId,
        {
          activationRequestedAt: expect.any(Date),
        },
        undefined,
        expect.anything(),
      )
      expect(mockValidateUser).toHaveBeenCalledWith(mockedAccountId, expect.anything())
    })

    it('hands off an expired admin activation to the new requester', async () => {
      mockGetUserByEmail.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId, environment: Environment.CUT, status: UserStatus.PENDING_REQUEST }],
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        status: UserStatus.PENDING_REQUEST,
        role: Role.DEFAULT,
        user: {
          id: mockedUserId,
          email: testEmail,
          firstName: 'Test',
          lastName: 'User',
        },
      })
      mockGetOrganizationVersionForRightsCheck.mockResolvedValue({
        id: mockedOrganizationVersionId,
        activatedLicence: [1],
      })
      mockOrganizationVersionActiveAccountsCount.mockResolvedValue(0)
      const expiredAccount = {
        id: 'expired-admin-account-id',
        role: Role.ADMIN,
        status: UserStatus.VALIDATED,
        activationRequestedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        user: { email: 'expired-admin@example.com', firstName: 'Expired', lastName: 'Admin' },
      }
      mockGetAccountsFromOrganizationForActivation.mockResolvedValue([expiredAccount])
      mockRemoveOtherAccountActivation.mockResolvedValue(true)
      mockValidateUser.mockResolvedValue(undefined)

      const result = await actualActivateEmail(testEmail, Environment.CUT)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe(EMAIL_SENT)
      }
      expect(mockRemoveOtherAccountActivation).toHaveBeenCalledWith(
        { id: mockedAccountId, organizationVersionId: mockedOrganizationVersionId },
        expiredAccount,
        expect.anything(),
      )
      expect(mockUpdateAccount).toHaveBeenCalledWith(
        mockedAccountId,
        {
          activationRequestedAt: expect.any(Date),
        },
        undefined,
        expect.anything(),
      )
      expect(mockValidateUser).toHaveBeenCalledWith(mockedAccountId, expect.anything())
    })

    it('blocks activation when the transactional handoff loses the race', async () => {
      mockGetUserByEmail.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId, environment: Environment.CUT, status: UserStatus.PENDING_REQUEST }],
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        status: UserStatus.PENDING_REQUEST,
        role: Role.DEFAULT,
        user: {
          id: mockedUserId,
          email: testEmail,
          firstName: 'Test',
          lastName: 'User',
        },
      })
      mockGetOrganizationVersionForRightsCheck.mockResolvedValue({
        id: mockedOrganizationVersionId,
        activatedLicence: [1],
      })
      mockOrganizationVersionActiveAccountsCount.mockResolvedValue(0)
      mockGetAccountsFromOrganizationForActivation.mockResolvedValue([
        {
          id: 'expired-account-id',
          role: Role.GESTIONNAIRE,
          status: UserStatus.VALIDATED,
          activationRequestedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
          user: { email: 'expired@example.com', firstName: 'Expired', lastName: 'User' },
        },
      ])
      mockRemoveOtherAccountActivation.mockResolvedValue(false)

      const result = await actualActivateEmail(testEmail, Environment.CUT)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.errorMessage).toBe(ORGANIZATION_ACTIVATION_IN_PROGRESS)
      }
      expect(mockValidateUser).not.toHaveBeenCalled()
    })
  })

  describe('Account already exists scenarios', () => {
    it('returns NOT_AUTHORIZED when account exists for CUT environment', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        status: UserStatus.ACTIVE,
      })

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.CUT)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.errorMessage).toBe(NOT_AUTHORIZED)
      }
    })

    it('sends activation request when TILT account exists but not active', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        status: UserStatus.PENDING_REQUEST,
      })
      mockActivateEmail.mockResolvedValue({ success: true, data: REQUEST_SENT })
      mockGetUserByEmail.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId, environment: Environment.TILT, status: UserStatus.IMPORTED }],
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        status: UserStatus.IMPORTED,
        role: Role.DEFAULT,
        organizationVersion: { environment: Environment.TILT, organizationId: mockedOrganizationId },
        user: {
          id: mockedUserId,
          email: testEmail,
          firstName: 'Test',
          lastName: 'User',
        },
      })
      mockGetOrganizationVersionForRightsCheck.mockResolvedValue({
        id: mockedOrganizationVersionId,
        activatedLicence: false,
      })
      mockOrganizationVersionActiveAccountsCount.mockResolvedValue(true)
      mockGetAccountFromUserOrganization.mockResolvedValue([
        {
          role: Role.ADMIN,
          status: UserStatus.ACTIVE,
          user: { email: 'admin@example.com' },
        },
      ])
      mockGetAccountsFromOrganization.mockResolvedValue([
        {
          role: Role.ADMIN,
          status: UserStatus.ACTIVE,
          user: { email: 'admin@example.com' },
        },
      ])

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.TILT)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe(REQUEST_SENT)
      }
      expect(mockSendActivationRequest).toHaveBeenCalledWith(
        ['admin@example.com'],
        testEmail.toLowerCase(),
        'Test User',
      )
    })

    it('returns NOT_AUTHORIZED when TILT account exists and is active', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        status: UserStatus.ACTIVE,
      })

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.TILT)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.errorMessage).toBe(NOT_AUTHORIZED)
      }
    })
  })

  describe('User creation scenarios', () => {
    it('creates new TILT user when user does not exist', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        accounts: [{ id: mockedAccountId }],
      })
      mockGetRawOrganizationBySiret.mockResolvedValue(null)
      mockGetValidAssociationNameBySiret.mockResolvedValue('Test Association')
      mockCreateOrganizationWithVersion.mockResolvedValue({ id: mockedOrganizationVersionId })
      mockValidateUser.mockResolvedValue(undefined)

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.TILT)

      expect(mockAddUser).toHaveBeenCalledWith({
        email: testEmail,
        firstName: '',
        lastName: '',
        accounts: {
          create: {
            status: UserStatus.IMPORTED,
            role: Role.DEFAULT,
            environment: Environment.TILT,
          },
        },
      })
      expect(mockGetValidAssociationNameBySiret).toHaveBeenCalledWith(testSiret)
      expect(mockCreateOrganizationWithVersion).toHaveBeenCalledWith(
        { wordpressId: testSiret, name: 'Test Association' },
        { environment: Environment.TILT },
      )
      expect(result.success).toBe(true)
      expect(mockActivateEmail).not.toHaveBeenCalled()
    })

    it('creates new account when user exists without account for environment', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue({ id: mockedUserId, email: testEmail })
      mockAddAccount.mockResolvedValue({ id: mockedAccountId })
      mockGetRawOrganizationBySiret.mockResolvedValue(null)
      mockGetValidAssociationNameBySiret.mockResolvedValue('Test Association')
      mockCreateOrganizationWithVersion.mockResolvedValue({ id: mockedOrganizationVersionId })
      mockValidateUser.mockResolvedValue(undefined)

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.TILT)

      expect(mockAddAccount).toHaveBeenCalledWith({
        user: { connect: { id: mockedUserId } },
        role: Role.DEFAULT,
        environment: Environment.TILT,
        status: UserStatus.IMPORTED,
      })
      expect(mockGetValidAssociationNameBySiret).toHaveBeenCalledWith(testSiret)
      expect(result.success).toBe(true)
      expect(mockActivateEmail).not.toHaveBeenCalled()
    })
  })

  describe('CUT environment with CNC code', () => {
    it('creates organization and site when CNC exists but organization does not', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        accounts: [{ id: mockedAccountId }],
      })
      mockFindCncByCncCode.mockResolvedValue({
        id: 'cnc-id',
        nom: 'Test CNC',
        codeInsee: '75001',
        commune: 'Paris',
      })
      mockGetRawOrganizationBySiteCNC.mockResolvedValue(null)
      mockGetOrganizationVersionByOrganizationIdAndEnvironment.mockResolvedValue(null)
      mockCreateOrganizationWithVersion.mockResolvedValue({
        id: mockedOrganizationVersionId,
        organizationId: mockedOrganizationId,
      })
      mockValidateUser.mockResolvedValue(undefined)

      const result = await signUpWithSiretOrCNC(testEmail, testCNC, Environment.CUT)

      expect(mockFindCncByCncCode).toHaveBeenCalledWith(testCNC)
      expect(mockCreateOrganizationWithVersion).toHaveBeenCalledWith(
        { name: 'Test CNC' },
        { environment: Environment.CUT },
      )
      expect(mockAddSite).toHaveBeenCalledWith({
        name: 'Test CNC',
        postalCode: '75001',
        city: 'Paris',
        cnc: {
          connectOrCreate: {
            create: {},
            where: { id: 'cnc-id' },
          },
        },
        organization: { connect: { id: mockedOrganizationId } },
      })
      expect(result.success).toBe(true)
    })

    it('uses existing organization when CNC and organization exist', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId }],
      })
      mockFindCncByCncCode.mockResolvedValue({
        id: 'cnc-id',
        nom: 'Test CNC',
        codeInsee: '75001',
        commune: 'Paris',
      })
      mockGetRawOrganizationBySiteCNC.mockResolvedValue({ id: mockedOrganizationId })
      mockGetOrganizationVersionByOrganizationIdAndEnvironment.mockResolvedValue({
        id: mockedOrganizationVersionId,
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        role: Role.DEFAULT,
        organizationVersionId: mockedOrganizationVersionId,
        organizationVersion: { environment: Environment.CUT, organizationId: mockedOrganizationId },
        user: { email: testEmail, firstName: 'Test', lastName: 'User' },
      })
      mockGetAccountsFromOrganization.mockResolvedValue([
        {
          role: Role.ADMIN,
          status: UserStatus.ACTIVE,
          user: { email: 'admin@example.com' },
        },
      ])

      const result = await signUpWithSiretOrCNC(testEmail, testCNC, Environment.CUT)

      expect(mockCreateOrganizationWithVersion).not.toHaveBeenCalled()
      expect(mockAddSite).not.toHaveBeenCalled()
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe(REQUEST_SENT)
      }
      expect(mockUpdateAccount).toHaveBeenCalledWith(
        mockedAccountId,
        {
          role: Role.DEFAULT,
          status: UserStatus.PENDING_REQUEST,
          organizationVersion: { connect: { id: mockedOrganizationVersionId } },
          activationRequestedAt: null,
        },
        undefined,
        expect.anything(),
      )
    })

    it('promotes and activates the requester after an expired reservation is handed off', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId }],
      })
      mockGetRawOrganizationBySiret.mockResolvedValue({ id: mockedOrganizationId })
      mockGetOrganizationVersionByOrganizationIdAndEnvironment.mockResolvedValue({ id: mockedOrganizationVersionId })
      const expiredReservation = {
        id: 'expired-account-id',
        role: Role.GESTIONNAIRE,
        status: UserStatus.VALIDATED,
        activationRequestedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        user: { email: 'expired@example.com', firstName: 'Expired', lastName: 'User' },
      }
      mockGetAccountsFromOrganizationForActivation.mockResolvedValue([expiredReservation])
      mockGetAccountsFromOrganization.mockResolvedValue([])
      mockRemoveOtherAccountActivation.mockResolvedValue(true)

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.CUT)

      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe(EMAIL_SENT)
      }
      expect(mockRemoveOtherAccountActivation).toHaveBeenCalledWith(
        { id: mockedAccountId, organizationVersionId: mockedOrganizationVersionId },
        expiredReservation,
        expect.anything(),
      )
      expect(mockGetAccountsFromOrganization).toHaveBeenCalledWith(mockedOrganizationVersionId, expect.anything())
      expect(mockUpdateAccount).toHaveBeenCalledWith(
        mockedAccountId,
        {
          role: Role.ADMIN,
          status: UserStatus.VALIDATED,
          organizationVersion: { connect: { id: mockedOrganizationVersionId } },
          activationRequestedAt: expect.any(Date),
        },
        undefined,
        expect.anything(),
      )
      expect(mockSendActivationEmail).toHaveBeenCalledWith(testEmail, expect.anything(), false, Environment.CUT)
      expect(mockSendActivationRequest).not.toHaveBeenCalled()
    })

    it('returns ORGANIZATION_ACTIVATION_IN_PROGRESS when another user started activating the organization recently', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId }],
      })
      mockGetRawOrganizationBySiret.mockResolvedValue({ id: mockedOrganizationId })
      mockGetOrganizationVersionByOrganizationIdAndEnvironment.mockResolvedValue({
        id: mockedOrganizationVersionId,
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        organizationVersionId: mockedOrganizationVersionId,
        organizationVersion: { environment: Environment.CUT, organizationId: mockedOrganizationId },
        user: { email: testEmail, firstName: 'Test', lastName: 'User' },
      })
      mockGetAccountsFromOrganizationForActivation.mockResolvedValue([
        {
          id: 'reserved-account-id',
          role: Role.GESTIONNAIRE,
          status: UserStatus.VALIDATED,
          activationRequestedAt: new Date(),
          user: { email: 'reserved@example.com', firstName: 'Reserved', lastName: 'User' },
        },
      ])

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.TILT)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.errorMessage).toBe(ORGANIZATION_ACTIVATION_IN_PROGRESS)
      }
      expect(mockSendActivationRequest).not.toHaveBeenCalled()
    })
  })

  describe('SIRET validation', () => {
    it('returns UNKNOWN_SIRET_OR_CNC when identifier is too short and not CNC', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        accounts: [{ id: mockedAccountId }],
      })
      mockFindCncByCncCode.mockResolvedValue(null)

      const result = await signUpWithSiretOrCNC(testEmail, '12345', Environment.CUT)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.errorMessage).toBe(UNKNOWN_SIRET_OR_CNC)
      }
    })

    it('returns NOT_ASSOCIATION_SIRET when TILT SIRET is not valid association', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        accounts: [{ id: mockedAccountId }],
      })
      mockGetRawOrganizationBySiret.mockResolvedValue(null)
      mockGetValidAssociationNameBySiret.mockResolvedValue(null)

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.TILT)

      expect(result.success).toBe(false)
      if (!result.success) {
        expect(result.errorMessage).toBe(NOT_ASSOCIATION_SIRET)
      }
      expect(mockGetValidAssociationNameBySiret).toHaveBeenCalledWith(testSiret)
    })

    it('allows signup when TILT SIRET is valid association', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        accounts: [{ id: mockedAccountId }],
      })
      mockGetRawOrganizationBySiret.mockResolvedValue(null)
      mockGetValidAssociationNameBySiret.mockResolvedValue('Test Association')
      mockCreateOrganizationWithVersion.mockResolvedValue({ id: mockedOrganizationVersionId })
      mockValidateUser.mockResolvedValue(undefined)

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.TILT)

      expect(mockGetValidAssociationNameBySiret).toHaveBeenCalledWith(testSiret)
      expect(mockCreateOrganizationWithVersion).toHaveBeenCalledWith(
        { wordpressId: testSiret, name: 'Test Association' },
        { environment: Environment.TILT },
      )
      expect(result.success).toBe(true)
    })
  })

  describe('CUT environment company name lookup', () => {
    it('fetches company name for CUT environment when organization does not exist', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        accounts: [{ id: mockedAccountId }],
      })
      mockGetRawOrganizationBySiret.mockResolvedValue(null)
      mockGetCompanyName.mockResolvedValue('Test Company')
      mockCreateOrganizationWithVersion.mockResolvedValue({ id: mockedOrganizationVersionId })
      mockValidateUser.mockResolvedValue(undefined)

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.CUT)

      expect(mockGetCompanyName).toHaveBeenCalledWith(testSiret)
      expect(mockCreateOrganizationWithVersion).toHaveBeenCalledWith(
        { wordpressId: testSiret, name: 'Test Company' },
        { environment: Environment.CUT },
      )
      expect(result.success).toBe(true)
    })
  })

  describe('Role assignment logic', () => {
    it('assigns ADMIN role when creating new organization', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        accounts: [{ id: mockedAccountId }],
      })
      mockGetRawOrganizationBySiret.mockResolvedValue(null)
      mockGetValidAssociationNameBySiret.mockResolvedValue('Test Association')
      mockCreateOrganizationWithVersion.mockResolvedValue({ id: mockedOrganizationVersionId })
      mockValidateUser.mockResolvedValue(undefined)

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.TILT)

      expect(mockUpdateAccount).toHaveBeenCalledWith(
        mockedAccountId,
        expect.objectContaining({
          role: Role.GESTIONNAIRE,
          status: UserStatus.VALIDATED,
          organizationVersion: { connect: { id: mockedOrganizationVersionId } },
          activationRequestedAt: expect.any(Date),
        }),
        undefined,
        expect.anything(),
      )
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe(EMAIL_SENT)
      }
    })

    it('assigns DEFAULT role when joining existing organization', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        accounts: [{ id: mockedAccountId }],
      })
      mockGetRawOrganizationBySiret.mockResolvedValue({ id: mockedOrganizationId })
      mockGetOrganizationVersionByOrganizationIdAndEnvironment.mockResolvedValue({
        id: mockedOrganizationVersionId,
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        role: Role.DEFAULT,
        organizationVersionId: mockedOrganizationVersionId,
        organizationVersion: { environment: Environment.CUT, organizationId: mockedOrganizationId },
        user: { email: testEmail },
      })
      mockGetAccountsFromOrganization.mockResolvedValue([
        {
          role: Role.ADMIN,
          status: UserStatus.ACTIVE,
          user: { email: 'admin@example.com' },
        },
      ])

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.CUT)

      expect(mockUpdateAccount).toHaveBeenCalledWith(
        mockedAccountId,
        {
          role: Role.DEFAULT,
          status: UserStatus.PENDING_REQUEST,
          organizationVersion: { connect: { id: mockedOrganizationVersionId } },
          activationRequestedAt: null,
        },
        undefined,
        expect.anything(),
      )
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe(REQUEST_SENT)
      }
    })
  })

  describe('Email flow scenarios', () => {
    it('sends activation request to admins when joining existing organization', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        firstName: 'Test',
        lastName: 'User',
        accounts: [{ id: mockedAccountId }],
      })
      mockGetRawOrganizationBySiret.mockResolvedValue({ id: mockedOrganizationId })
      mockGetOrganizationVersionByOrganizationIdAndEnvironment.mockResolvedValue({
        id: mockedOrganizationVersionId,
      })
      mockGetAccountById.mockResolvedValue({
        id: mockedAccountId,
        role: Role.DEFAULT,
        organizationVersionId: mockedOrganizationVersionId,
        organizationVersion: { environment: Environment.CUT, organizationId: mockedOrganizationId },
        user: { email: testEmail, firstName: 'Test', lastName: 'User' },
      })
      mockGetAccountsFromOrganization.mockResolvedValue([
        {
          role: Role.ADMIN,
          status: UserStatus.ACTIVE,
          user: { email: 'admin@example.com' },
        },
        {
          role: Role.GESTIONNAIRE,
          status: UserStatus.ACTIVE,
          user: { email: 'gestionnaire@example.com' },
        },
        {
          role: Role.DEFAULT,
          status: UserStatus.ACTIVE,
          user: { email: 'member@example.com' },
        },
      ])

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.CUT)

      expect(mockSendActivationRequest).toHaveBeenCalledWith(
        ['admin@example.com', 'gestionnaire@example.com'],
        testEmail.toLowerCase(),
        'Test User',
        Environment.CUT,
      )
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe(REQUEST_SENT)
      }
    })

    it('validates user and sends activation when creating new organization', async () => {
      mockGetAccountByEmailAndEnvironment.mockResolvedValue(null)
      mockGetUserByEmail.mockResolvedValue(null)
      mockAddUser.mockResolvedValue({
        id: mockedUserId,
        email: testEmail,
        accounts: [{ id: mockedAccountId }],
      })
      mockGetRawOrganizationBySiret.mockResolvedValue(null)
      mockGetCompanyName.mockResolvedValue('Test Company')
      mockCreateOrganizationWithVersion.mockResolvedValue({ id: mockedOrganizationVersionId })
      mockValidateUser.mockResolvedValue(undefined)

      const result = await signUpWithSiretOrCNC(testEmail, testSiret, Environment.CUT)

      expect(mockUpdateAccount).toHaveBeenCalledWith(
        mockedAccountId,
        expect.objectContaining({
          role: Role.ADMIN,
          status: UserStatus.VALIDATED,
          activationRequestedAt: expect.any(Date),
        }),
        undefined,
        expect.anything(),
      )
      expect(result.success).toBe(true)
      if (result.success) {
        expect(result.data).toBe(EMAIL_SENT)
      }
    })
  })

  describe('validateMember', () => {
    const member = {
      id: 'pending-member-id',
      organizationVersionId: mockedOrganizationVersionId,
      role: Role.DEFAULT,
      status: UserStatus.PENDING_REQUEST,
      user: {
        email: testEmail,
        firstName: 'Member',
        lastName: 'User',
      },
    }

    beforeEach(() => {
      jest.clearAllMocks()
      mockCanAddMember.mockReturnValue(true)
      mockCanChangeRole.mockReturnValue(true)
      mockDbActualizedAuth.mockResolvedValue(getMockedDbActualizedAuth({}, { environment: Environment.TILT }))
      mockGetAccountByEmailAndOrganizationVersionId.mockResolvedValue(member)
      mockGetAccountById.mockResolvedValue({
        id: member.id,
        organizationVersionId: mockedOrganizationVersionId,
        role: Role.DEFAULT,
      })
      mockGetAccountFromUserOrganization.mockResolvedValue([])
      mockChangeAccountRole.mockResolvedValue(undefined)
    })

    it('activates a pending member already active in another environment', async () => {
      mockGetUserByEmail
        .mockResolvedValueOnce({
          accounts: [
            { environment: Environment.BC, status: UserStatus.ACTIVE },
            { environment: Environment.TILT, status: UserStatus.PENDING_REQUEST },
          ],
        })
        .mockResolvedValueOnce({
          accounts: [
            { environment: Environment.BC, status: UserStatus.ACTIVE },
            { environment: Environment.TILT, status: UserStatus.ACTIVE },
          ],
        })

      const result = await validateMember(testEmail, Role.DEFAULT)

      expect(mockUpdateAccount).toHaveBeenCalledWith(member.id, { status: UserStatus.ACTIVE })
      expect(mockValidateUser).not.toHaveBeenCalled()
      expect(mockSendAddedActiveUserEmail).toHaveBeenCalledWith(
        testEmail,
        expect.any(String),
        'Member',
        Environment.TILT,
        [Environment.BC, Environment.TILT],
        '',
      )
      expect(mockSendNewUserEmail).not.toHaveBeenCalled()
      expect(result.success).toBe(true)
    })

    it('keeps the normal validation flow for a non-pending member', async () => {
      mockGetAccountByEmailAndOrganizationVersionId.mockResolvedValue({
        ...member,
        status: UserStatus.VALIDATED,
      })
      mockGetUserByEmail.mockResolvedValue({
        accounts: [{ environment: Environment.BC, status: UserStatus.ACTIVE }],
      })

      await validateMember(testEmail, Role.DEFAULT)

      expect(mockValidateUser).toHaveBeenCalledWith(member.id)
      expect(mockUpdateAccount).not.toHaveBeenCalledWith(member.id, { status: UserStatus.ACTIVE })
    })

    it('keeps password setup for a pending member not active elsewhere', async () => {
      mockUpdateUserResetToken.mockResolvedValue('activation-token')
      mockGetUserByEmail.mockResolvedValue({
        accounts: [{ environment: Environment.TILT, status: UserStatus.PENDING_REQUEST }],
      })

      await validateMember(testEmail, Role.DEFAULT)

      expect(mockValidateUser).toHaveBeenCalledWith(member.id)
      expect(mockUpdateAccount).not.toHaveBeenCalledWith(member.id, { status: UserStatus.ACTIVE })
      expect(mockSendNewUserEmail).toHaveBeenCalledWith(
        testEmail,
        'activation-token',
        'mocked-first-name mocked-last-name',
        'Member',
        Environment.TILT,
      )
    })
  })
})
