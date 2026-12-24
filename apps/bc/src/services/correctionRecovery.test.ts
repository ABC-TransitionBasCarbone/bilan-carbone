import { setCorrectionArchived } from '@/services/serverFunctions/archiveCorrection'
import { recoverCorrection } from '@/services/serverFunctions/recoverCorrection'
import { recoverCorrectionWithOptionalArchive } from './correctionRecovery'

jest.mock('@/services/serverFunctions/archiveCorrection', () => ({ setCorrectionArchived: jest.fn() }))
jest.mock('@/services/serverFunctions/recoverCorrection', () => ({ recoverCorrection: jest.fn() }))

const studyId = 'original'
const recovered = { success: true, data: { id: 'new-copy' } } as const

describe('recoverCorrectionWithOptionalArchive', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(recoverCorrection).mockResolvedValue(recovered)
  })

  it('only recovers when archiving is not requested', async () => {
    await expect(recoverCorrectionWithOptionalArchive(studyId, false)).resolves.toEqual({
      ...recovered,
      archiveFailed: false,
    })
    expect(setCorrectionArchived).not.toHaveBeenCalled()
  })

  it('archives the original after a successful recovery', async () => {
    jest.mocked(setCorrectionArchived).mockResolvedValue({ success: true, data: undefined })
    await expect(recoverCorrectionWithOptionalArchive(studyId, true)).resolves.toEqual({
      ...recovered,
      archiveFailed: false,
    })
    expect(setCorrectionArchived).toHaveBeenCalledWith({ studyId, archived: true })
    expect(jest.mocked(recoverCorrection).mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(setCorrectionArchived).mock.invocationCallOrder[0],
    )
  })

  it('does not archive when recovery fails', async () => {
    const failure = { success: false, errorMessage: 'recovery failed' } as const
    jest.mocked(recoverCorrection).mockResolvedValue(failure)
    await expect(recoverCorrectionWithOptionalArchive(studyId, true)).resolves.toEqual(failure)
    expect(setCorrectionArchived).not.toHaveBeenCalled()
  })

  it('does not archive when the recovery request throws', async () => {
    jest.mocked(recoverCorrection).mockRejectedValue(new Error('network error'))
    await expect(recoverCorrectionWithOptionalArchive(studyId, true)).rejects.toThrow('network error')
    expect(setCorrectionArchived).not.toHaveBeenCalled()
  })

  it('preserves the new copy when archiving fails', async () => {
    jest.mocked(setCorrectionArchived).mockResolvedValue({ success: false, errorMessage: 'archive failed' })
    await expect(recoverCorrectionWithOptionalArchive(studyId, true)).resolves.toEqual({
      ...recovered,
      archiveFailed: true,
    })
  })

  it('preserves the new copy when the archive request throws', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation()
    jest.mocked(setCorrectionArchived).mockRejectedValue(new Error('network error'))
    await expect(recoverCorrectionWithOptionalArchive(studyId, true)).resolves.toEqual({
      ...recovered,
      archiveFailed: true,
    })
    log.mockRestore()
  })
})
