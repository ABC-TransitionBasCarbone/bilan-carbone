import withAuth, { UserSessionProps } from '@/components/hoc/withAuth'
import withStudyDetails, { StudyProps } from '@/components/hoc/withStudyDetails'
import StudyDataEntryInfographyPage from '@/components/pages/StudyDataEntryInfographyPage'
import { isOrganizationVersionCR } from '@/db/organization'
import { canDeleteStudy, canDuplicateStudy, getEnvironmentsForDuplication } from '@/services/permissions/study'
import { canArchiveCorrectionStudy } from '@/services/permissions/study.utils'
import { getCorrectionOrganizationId } from '@/services/serverFunctions/archiveCorrection'
import { NEWGetAccountRoleOnStudyWithId } from '@/services/serverFunctions/study'
import { getAccountRoleOnStudy } from '@/utils/study'
import NotFound from '@abc-transitionbascarbone/common/components/pages/NotFound'
import { isCourseEnvironment } from '@abc-transitionbascarbone/common/utils/environments'

const DataEntry = async ({ study, user, studyId }: StudyProps & UserSessionProps) => {
  const userRole = await NEWGetAccountRoleOnStudyWithId(user, studyId)

  if (!userRole.success || !userRole.data) {
    return <NotFound />
  }
  const [canDelete, canDuplicate, duplicableEnvironments, userOrgIsCR, correctionOrganizationResponse] =
    await Promise.all([
      canDeleteStudy(studyId),
      canDuplicateStudy(studyId),
      getEnvironmentsForDuplication(studyId),
      isOrganizationVersionCR(user.organizationVersionId),
      isCourseEnvironment(user.environment) ? getCorrectionOrganizationId() : null,
    ])

  if (correctionOrganizationResponse && !correctionOrganizationResponse.success) {
    throw new Error(correctionOrganizationResponse.errorMessage)
  }
  const correctionOrganizationId = correctionOrganizationResponse?.data ?? null

  return (
    <StudyDataEntryInfographyPage
      study={study}
      userRole={userRole.data}
      canArchive={canArchiveCorrectionStudy(user, study, correctionOrganizationId, getAccountRoleOnStudy(user, study))}
      canDeleteStudy={canDelete}
      canDuplicateStudy={canDuplicate}
      duplicableEnvironments={duplicableEnvironments}
      organizationVersionId={userOrgIsCR ? study.organizationVersionId : null}
    />
  )
}

export default withAuth(withStudyDetails(DataEntry))
