import { setCorrectionArchived } from '@/services/serverFunctions/archiveCorrection'
import { recoverCorrection } from '@/services/serverFunctions/recoverCorrection'

export const recoverCorrectionWithOptionalArchive = async (studyId: string, archive: boolean) => {
  const result = await recoverCorrection(studyId)
  if (!result.success) {
    return result
  }
  if (!archive) {
    return { ...result, archiveFailed: false }
  }

  try {
    const archived = await setCorrectionArchived({ studyId, archived: true })
    return { ...result, archiveFailed: !archived.success }
  } catch (error) {
    console.error('Could not archive correction after recovery', { studyId, error })
    return { ...result, archiveFailed: true }
  }
}
