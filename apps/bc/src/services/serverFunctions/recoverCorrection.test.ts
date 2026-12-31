import { getProfessorCorrectionClient } from '@/db/organizationVersions'
import { getStudyById, getStudyForNavbar, getStudyTemplates } from '@/db/study'
import { canArchiveCorrectionStudy } from '@/services/permissions/study.utils'
import { copyProfessorCorrections } from '@/services/trainingCorrection'
import { getAccountRoleOnStudy } from '@/utils/study'
import { Environment, StudyRole } from '@abc-transitionbascarbone/common/db/enums'
import { recoverCorrection } from './recoverCorrection'

const mockTransaction = {}

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: {
    $transaction: (callback: (tx: typeof mockTransaction) => Promise<unknown>) => callback(mockTransaction),
  },
}))
jest.mock('@/db/organizationVersions', () => ({ getProfessorCorrectionClient: jest.fn() }))
jest.mock('@/db/study', () => ({
  getStudyById: jest.fn(),
  getStudyForNavbar: jest.fn(),
  getStudyTemplates: jest.fn(),
}))
jest.mock('@/services/permissions/study.utils', () => ({ canArchiveCorrectionStudy: jest.fn() }))
jest.mock('@/services/trainingCorrection', () => ({ copyProfessorCorrections: jest.fn() }))
jest.mock('@/utils/study', () => ({ getAccountRoleOnStudy: jest.fn() }))
jest.mock('@/utils/userAccounts', () => ({
  accountWithUserToUserSession: jest.fn().mockReturnValue({ accountId: 'trainer', environment: Environment.COURSE_BC }),
}))
jest.mock('@/utils/serverResponse', () => ({
  withServerResponse: async (_name: string, fn: () => Promise<unknown>) => ({ success: true, data: await fn() }),
}))
jest.mock('../auth', () => ({
  getAuthenticatedAccountWithOrga: jest.fn().mockResolvedValue({
    id: 'trainer',
    organizationVersionId: 'trainer-organization',
    organizationVersion: { organizationId: 'trainer-org' },
    environment: Environment.COURSE_BC,
  }),
}))

const studyId = '11111111-1111-4111-8111-111111111111'
const template = { id: 'template', organizationVersion: { environment: Environment.BC } }
const current = {
  id: studyId,
  sourceTemplateStudyId: template.id,
  organizationVersionId: 'correction-client',
  organizationVersion: { organization: { id: 'client-org' } },
}
const mockStudyById = getStudyById as jest.Mock
const mockStudyForNavbar = getStudyForNavbar as jest.Mock
const mockTemplates = getStudyTemplates as jest.Mock
const mockRecover = copyProfessorCorrections as jest.Mock

describe('recoverCorrection', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockStudyForNavbar.mockResolvedValue({})
    jest
      .mocked(getProfessorCorrectionClient)
      .mockResolvedValue({ id: 'correction-client', organizationId: 'client-org' })
    jest
      .mocked(canArchiveCorrectionStudy)
      .mockImplementation(
        (_user, _study, clientId, role) => clientId === 'correction-client' && role === StudyRole.Validator,
      )
    jest.mocked(getAccountRoleOnStudy).mockReturnValue(StudyRole.Validator)
    mockStudyById.mockImplementation(async (id) => (id === studyId ? current : template))
    mockTemplates.mockResolvedValue([{ studyId: template.id }])
    mockRecover.mockResolvedValue([{ id: 'new-copy' }])
  })

  it('creates a new copy from the official template, not the modified study', async () => {
    await expect(recoverCorrection(studyId)).resolves.toEqual({ success: true, data: { id: 'new-copy' } })
    expect(getProfessorCorrectionClient).toHaveBeenCalledWith(
      'trainer-organization',
      Environment.COURSE_BC,
      mockTransaction,
    )
    expect(canArchiveCorrectionStudy).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      'correction-client',
      StudyRole.Validator,
    )
    expect(copyProfessorCorrections).toHaveBeenCalledWith(
      mockTransaction,
      [template],
      { organizationVersionId: 'correction-client', organizationId: 'client-org' },
      { accountId: 'trainer', organizationId: 'trainer-org', environment: Environment.COURSE_BC },
    )
  })

  it.each([StudyRole.Editor, StudyRole.Reader, null])('rejects recovery for role %s', async (role) => {
    jest.mocked(getAccountRoleOnStudy).mockReturnValue(role)
    const log = jest.spyOn(console, 'error').mockImplementation()
    await expect(recoverCorrection(studyId)).rejects.toThrow()
    expect(copyProfessorCorrections).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('rejects recovery outside the correction space', async () => {
    jest.mocked(getProfessorCorrectionClient).mockResolvedValue({ id: 'other-client', organizationId: 'client-org' })
    const log = jest.spyOn(console, 'error').mockImplementation()
    await expect(recoverCorrection(studyId)).rejects.toThrow()
    expect(copyProfessorCorrections).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('rejects a template that is no longer registered', async () => {
    mockTemplates.mockResolvedValue([])
    await expect(recoverCorrection(studyId)).rejects.toThrow('no longer available')
    expect(copyProfessorCorrections).not.toHaveBeenCalled()
  })

  it('rejects a study that is not a correction', async () => {
    mockStudyById.mockResolvedValue({ ...current, sourceTemplateStudyId: null })
    await expect(recoverCorrection(studyId)).rejects.toThrow('not a correction copy')
    expect(copyProfessorCorrections).not.toHaveBeenCalled()
  })

  it('rejects a template from a different environment', async () => {
    mockStudyById.mockImplementation(async (id) =>
      id === studyId ? current : { ...template, organizationVersion: { environment: Environment.TILT } },
    )
    await expect(recoverCorrection(studyId)).rejects.toThrow('Invalid correction template')
    expect(copyProfessorCorrections).not.toHaveBeenCalled()
  })

  it('rejects an invalid study id before copying', async () => {
    await expect(recoverCorrection('invalid')).rejects.toThrow()
    expect(copyProfessorCorrections).not.toHaveBeenCalled()
  })
})
