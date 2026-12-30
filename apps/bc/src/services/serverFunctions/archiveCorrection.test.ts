import { getProfessorCorrectionClient } from '@/db/organizationVersions'
import { getStudyForNavbar, updateStudy } from '@/db/study'
import { canArchiveCorrectionStudy } from '@/services/permissions/study.utils'
import { getMockeFullStudy } from '@/tests/utils/models/study'
import { getAccountRoleOnStudy } from '@/utils/study'
import { Environment, StudyRole } from '@abc-transitionbascarbone/common/db/enums'
import { getAuthenticatedAccountWithOrga } from '../auth'
import { getCorrectionOrganizationId, setCorrectionArchived } from './archiveCorrection'

jest.mock('@/db/organizationVersions', () => ({ getProfessorCorrectionClient: jest.fn() }))
jest.mock('@/db/study', () => ({ getStudyForNavbar: jest.fn(), updateStudy: jest.fn() }))
jest.mock('@/services/permissions/study.utils', () => ({ canArchiveCorrectionStudy: jest.fn() }))
jest.mock('@/utils/study', () => ({ getAccountRoleOnStudy: jest.fn() }))
jest.mock('@/utils/userAccounts', () => ({ accountWithUserToUserSession: jest.fn().mockReturnValue({}) }))
jest.mock('@/utils/serverResponse', () => ({
  withServerResponse: async (_name: string, fn: () => Promise<unknown>) => ({ success: true, data: await fn() }),
}))
jest.mock('../auth', () => ({ getAuthenticatedAccountWithOrga: jest.fn() }))

const studyId = '11111111-1111-4111-8111-111111111111'
const mockAuth = getAuthenticatedAccountWithOrga as jest.Mock

describe('setCorrectionArchived', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAuth.mockResolvedValue({
      id: 'trainer',
      organizationVersionId: 'trainer-org',
      organizationVersion: { professorCourseSessions: [{ id: 'session' }] },
      environment: Environment.COURSE_BC,
    })
    jest.mocked(getStudyForNavbar).mockResolvedValue({ ...getMockeFullStudy(), transitionPlan: null })
    jest.mocked(getProfessorCorrectionClient).mockResolvedValue({ id: 'client', organizationId: 'org' })
    jest
      .mocked(canArchiveCorrectionStudy)
      .mockImplementation((_user, _study, _organizationId, role) => role === StudyRole.Validator)
    jest.mocked(getAccountRoleOnStudy).mockReturnValue(StudyRole.Validator)
  })

  it.each([true, false])('sets the shared archive state to %s', async (archived) => {
    await expect(setCorrectionArchived({ studyId, archived })).resolves.toEqual({ success: true, data: undefined })
    expect(updateStudy).toHaveBeenCalledWith(studyId, { archived })
  })

  it.each(['missing study', 'permission'])('rejects a request without %s', async (missing) => {
    if (missing === 'missing study') {
      jest.mocked(getStudyForNavbar).mockResolvedValue(null)
    } else if (missing === 'permission') {
      jest.mocked(canArchiveCorrectionStudy).mockReturnValue(false)
    }
    const log = jest.spyOn(console, 'error').mockImplementation()
    await expect(setCorrectionArchived({ studyId, archived: true })).rejects.toThrow()
    expect(updateStudy).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it.each([StudyRole.Editor, StudyRole.Reader, null])('rejects archive changes for role %s', async (role) => {
    jest.mocked(getAccountRoleOnStudy).mockReturnValue(role)
    const log = jest.spyOn(console, 'error').mockImplementation()
    await expect(setCorrectionArchived({ studyId, archived: true })).rejects.toThrow()
    await expect(setCorrectionArchived({ studyId, archived: false })).rejects.toThrow()
    expect(updateStudy).not.toHaveBeenCalled()
    log.mockRestore()
  })

  it('finds the same correction organization as the import', async () => {
    await expect(getCorrectionOrganizationId()).resolves.toEqual({ success: true, data: 'client' })
    expect(getProfessorCorrectionClient).toHaveBeenCalledWith('trainer-org', Environment.COURSE_BC)
  })

  it('does not expose a correction organization to a non-trainer', async () => {
    mockAuth.mockResolvedValue({
      environment: Environment.COURSE_BC,
      organizationVersion: { professorCourseSessions: [] },
    })
    await expect(getCorrectionOrganizationId()).resolves.toEqual({ success: true, data: null })
    expect(getProfessorCorrectionClient).not.toHaveBeenCalled()
  })

  it('rejects invalid input without updating the study', async () => {
    await expect(setCorrectionArchived({ studyId: 'invalid', archived: true })).rejects.toThrow()
    expect(updateStudy).not.toHaveBeenCalled()
  })
})
