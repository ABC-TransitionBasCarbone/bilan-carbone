import { getCourseSessionForProfessor } from '@/db/courseSession'
import { getProfessorCorrectionClient } from '@/db/organizationVersions'
import { getStudiesForCorrectionSharing, getStudyForNavbar } from '@/db/study'
import {
  getCorrectionDeliverySession,
  getCorrectionEmissionFactorVersions,
  recordCorrectionDelivery,
} from '@/db/studyCorrectionDelivery'
import { canArchiveCorrectionStudy } from '@/services/permissions/study.utils'
import { addPlanToStudyCorrection, copyStudyCorrection } from '@/services/trainingCorrection'
import { getAccountRoleOnStudy } from '@/utils/study'
import { accountWithUserToUserSession } from '@/utils/userAccounts'
import { Environment, Import, StudyRole } from '@abc-transitionbascarbone/common/db/enums'
import { getCorrectionTargetSnapshot } from '../studyCorrectionSharing'
import {
  getCorrectionStudiesForSession,
  previewCorrectionSharing,
  recordCorrectionSharing,
} from './studyCorrectionSharing'

const mockTransaction = {}

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: {
    $transaction: (callback: (tx: typeof mockTransaction) => Promise<unknown>) => callback(mockTransaction),
  },
}))
jest.mock('@/db/courseSession', () => ({ getCourseSessionForProfessor: jest.fn() }))
jest.mock('@/db/organizationVersions', () => ({ getProfessorCorrectionClient: jest.fn() }))
jest.mock('@/db/study', () => ({
  getStudiesForCorrectionSharing: jest.fn(),
  getStudyById: jest.fn().mockResolvedValue({ id: 'source' }),
  getStudyForNavbar: jest.fn(),
}))
jest.mock('@/db/studyCorrectionDelivery', () => ({
  getCorrectionDeliverySession: jest.fn(),
  getCorrectionEmissionFactorVersions: jest.fn(),
  recordCorrectionDelivery: jest.fn(),
}))
jest.mock('@/services/permissions/study.utils', () => ({
  canArchiveCorrectionStudy: jest.fn(),
}))
jest.mock('@/services/trainingCorrection', () => ({
  copyStudyCorrection: jest.fn().mockResolvedValue({ id: 'copied' }),
  addPlanToStudyCorrection: jest.fn(),
}))
jest.mock('@/utils/study', () => ({ getAccountRoleOnStudy: jest.fn() }))
jest.mock('@/utils/userAccounts', () => ({
  accountWithUserToUserSession: jest.fn().mockReturnValue({
    accountId: 'trainer',
    organizationVersionId: 'trainer-organization',
    environment: 'COURSE_BC',
  }),
}))
jest.mock('@/utils/serverResponse', () => ({
  withServerResponse: async (_name: string, fn: () => Promise<unknown>) => ({ success: true, data: await fn() }),
}))
jest.mock('../auth', () => ({
  getAuthenticatedAccountWithOrga: jest.fn().mockResolvedValue({
    id: 'trainer',
    organizationVersionId: 'trainer-organization',
    environment: 'COURSE_BC',
  }),
}))

const studyId = '11111111-1111-4111-8111-111111111111'
const courseSessionId = '22222222-2222-4222-8222-222222222222'
const recipient = {
  id: 'trainee',
  organizationVersionId: 'trainee-organization',
  firstName: 'Ada',
  lastName: 'Martin',
}
const mockGetStudyForNavbar = getStudyForNavbar as jest.Mock
const mockGetStudiesForCorrectionSharing = getStudiesForCorrectionSharing as jest.Mock
const mockGetCourseSessionForProfessor = getCourseSessionForProfessor as jest.Mock
const mockGetCorrectionDeliverySession = getCorrectionDeliverySession as jest.Mock
const mockAccountWithUserToUserSession = accountWithUserToUserSession as jest.Mock

describe('recordCorrectionSharing', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest
      .mocked(getProfessorCorrectionClient)
      .mockResolvedValue({ id: 'correction-client', organizationId: 'client-org' })
    mockGetStudyForNavbar.mockResolvedValue({
      organizationVersion: { id: 'correction-client' },
      transitionPlan: { id: 'plan' },
    })
    jest.mocked(getAccountRoleOnStudy).mockReturnValue(StudyRole.Validator)
    jest
      .mocked(canArchiveCorrectionStudy)
      .mockImplementation(
        (_user, study, clientId, role) => study.organizationVersion.id === clientId && role === StudyRole.Validator,
      )
    jest
      .mocked(getCorrectionEmissionFactorVersions)
      .mockResolvedValue([
        [{ source: Import.BaseEmpreinte, importVersionId: 'version' }],
        [{ source: Import.BaseEmpreinte, importVersionId: 'version' }],
      ])
  })

  it.each([false, true])('copies a first correction with includePlan=%s', async (includePlan) => {
    mockGetCorrectionDeliverySession.mockResolvedValue({
      name: 'Session',
      correctionDeliveries: [],
      traineeOrganizations: [
        {
          organizationVersionId: recipient.organizationVersionId,
          organizationVersion: { userAccounts: [{ id: recipient.id, user: recipient }] },
        },
      ],
    })

    await expect(
      recordCorrectionSharing({
        studyId,
        courseSessionId,
        includePlan,
        confirmationName: 'Session',
        targetSnapshot: getCorrectionTargetSnapshot([{ ...recipient, status: 'notSent' }]),
      }),
    ).resolves.toEqual({ success: true, data: { status: 'recorded' } })
    expect(copyStudyCorrection).toHaveBeenCalledWith(
      mockTransaction,
      { id: 'source' },
      'Session',
      { accountId: 'trainer', environment: 'COURSE_BC' },
      recipient.organizationVersionId,
      [recipient.id],
      includePlan,
    )
    expect(addPlanToStudyCorrection).not.toHaveBeenCalled()
    expect(recordCorrectionDelivery).toHaveBeenCalled()
  })

  it('only adds the plan when the correction was already sent', async () => {
    mockGetCorrectionDeliverySession.mockResolvedValue({
      name: 'Session',
      correctionDeliveries: [
        {
          recipientOrganizationVersionId: recipient.organizationVersionId,
          copiedStudyId: 'copied',
          transitionPlanSentAt: null,
        },
      ],
      traineeOrganizations: [
        {
          organizationVersionId: recipient.organizationVersionId,
          organizationVersion: { userAccounts: [{ id: recipient.id, user: recipient }] },
        },
      ],
    })

    await expect(
      recordCorrectionSharing({
        studyId,
        courseSessionId,
        includePlan: true,
        confirmationName: 'Session',
        targetSnapshot: getCorrectionTargetSnapshot([{ ...recipient, status: 'withoutPlan' }]),
      }),
    ).resolves.toEqual({ success: true, data: { status: 'recorded' } })
    expect(addPlanToStudyCorrection).toHaveBeenCalledWith(
      mockTransaction,
      { id: 'source' },
      'copied',
      recipient.organizationVersionId,
    )
    expect(copyStudyCorrection).not.toHaveBeenCalled()
  })

  it('blocks delivery if versions change after the preview', async () => {
    mockGetCorrectionDeliverySession.mockResolvedValue({
      name: 'Session',
      correctionDeliveries: [],
      traineeOrganizations: [
        {
          organizationVersionId: recipient.organizationVersionId,
          organizationVersion: { userAccounts: [{ id: recipient.id, user: recipient }] },
        },
      ],
    })

    const preview = await previewCorrectionSharing({ studyId, courseSessionId })
    expect(preview.success && preview.data.versionsCompatible).toBe(true)
    expect(getCorrectionEmissionFactorVersions).toHaveBeenCalledWith(expect.anything(), studyId, Environment.COURSE_BC)

    jest
      .mocked(getCorrectionEmissionFactorVersions)
      .mockResolvedValue([
        [{ source: Import.BaseEmpreinte, importVersionId: 'old-version' }],
        [{ source: Import.BaseEmpreinte, importVersionId: 'new-version' }],
      ])
    const result = await recordCorrectionSharing({
      studyId,
      courseSessionId,
      includePlan: false,
      confirmationName: 'Session',
      targetSnapshot: getCorrectionTargetSnapshot([{ ...recipient, status: 'notSent' }]),
    })

    expect(result).toMatchObject({ success: true, data: { status: 'changed', preview: { versionsCompatible: false } } })
    expect(copyStudyCorrection).not.toHaveBeenCalled()
    expect(addPlanToStudyCorrection).not.toHaveBeenCalled()
    expect(recordCorrectionDelivery).not.toHaveBeenCalled()
  })

  it.each([StudyRole.Editor, StudyRole.Reader, null])('rejects sharing previews for role %s', async (role) => {
    jest.mocked(getAccountRoleOnStudy).mockReturnValue(role)
    const log = jest.spyOn(console, 'error').mockImplementation()
    await expect(previewCorrectionSharing({ studyId, courseSessionId })).rejects.toThrow()
    expect(getCorrectionDeliverySession).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('rejects sharing a study outside the correction space', async () => {
    jest.mocked(getProfessorCorrectionClient).mockResolvedValue({ id: 'other-client', organizationId: 'client-org' })
    const log = jest.spyOn(console, 'error').mockImplementation()
    await expect(previewCorrectionSharing({ studyId, courseSessionId })).rejects.toThrow()
    expect(getCorrectionDeliverySession).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('rejects sharing when the user has no organization', async () => {
    mockAccountWithUserToUserSession.mockReturnValueOnce({ accountId: 'trainer', organizationVersionId: null })
    const log = jest.spyOn(console, 'error').mockImplementation()
    await expect(previewCorrectionSharing({ studyId, courseSessionId })).rejects.toThrow()
    expect(getProfessorCorrectionClient).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('only lists studies authorized for sharing', async () => {
    mockGetCourseSessionForProfessor.mockResolvedValue({})
    mockGetStudiesForCorrectionSharing.mockResolvedValue([
      { id: 'allowed', name: 'Allowed', organizationVersion: { id: 'correction-client' } },
      { id: 'other', name: 'Other', organizationVersion: { id: 'other-client' } },
    ])
    await expect(getCorrectionStudiesForSession(courseSessionId)).resolves.toEqual({
      success: true,
      data: [{ id: 'allowed', name: 'Allowed' }],
    })
  })
})
