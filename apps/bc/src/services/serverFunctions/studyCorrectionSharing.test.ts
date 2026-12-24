import {
  getCorrectionDeliverySession,
  getCorrectionEmissionFactorVersions,
  recordCorrectionDelivery,
} from '@/db/studyCorrectionDelivery'
import { addPlanToStudyCorrection, copyStudyCorrection } from '@/services/trainingCorrection'
import { Environment, Import } from '@abc-transitionbascarbone/common/db/enums'
import { getCorrectionTargetSnapshot } from '../studyCorrectionSharing'
import { previewCorrectionSharing, recordCorrectionSharing } from './studyCorrectionSharing'

const mockTransaction = {}

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: {
    $transaction: (callback: (tx: typeof mockTransaction) => Promise<unknown>) => callback(mockTransaction),
  },
}))
jest.mock('@/db/courseSession', () => ({ getCourseSessionForProfessor: jest.fn() }))
jest.mock('@/db/study', () => ({
  getStudiesForCorrectionSharing: jest.fn(),
  getStudyById: jest.fn().mockResolvedValue({ id: 'source' }),
  getStudyForNavbar: jest.fn().mockResolvedValue({ transitionPlan: { id: 'plan' } }),
}))
jest.mock('@/db/studyCorrectionDelivery', () => ({
  getCorrectionDeliverySession: jest.fn(),
  getCorrectionEmissionFactorVersions: jest.fn(),
  recordCorrectionDelivery: jest.fn(),
}))
jest.mock('@/services/permissions/study.utils', () => ({
  canTriggerSpecialActionsOnStudy: jest.fn().mockReturnValue(true),
}))
jest.mock('@/services/trainingCorrection', () => ({
  copyStudyCorrection: jest.fn().mockResolvedValue({ id: 'copied' }),
  addPlanToStudyCorrection: jest.fn(),
}))
jest.mock('@/utils/study', () => ({ getAccountRoleOnStudy: jest.fn().mockReturnValue('Validator') }))
jest.mock('@/utils/userAccounts', () => ({
  accountWithUserToUserSession: jest.fn().mockReturnValue({ accountId: 'trainer', environment: 'COURSE_BC' }),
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
const mockGetCorrectionDeliverySession = getCorrectionDeliverySession as jest.Mock

describe('recordCorrectionSharing', () => {
  beforeEach(() => {
    jest.clearAllMocks()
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
})
