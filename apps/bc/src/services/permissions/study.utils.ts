import { isAdminOnOrga, type CourseAccess } from '@/utils/organization'
import { Environment, StudyRole } from '@abc-transitionbascarbone/common/db/enums'
import { isCourseEnvironment } from '@abc-transitionbascarbone/common/utils/environments'
import { UserSession } from 'next-auth'

export const isAdminOnStudyOrga = (
  user: Pick<UserSession, 'role' | 'organizationVersionId'>,
  studyOrganizationVersion: {
    id: string
    parentId: string | null
  },
) => isAdminOnOrga(user, studyOrganizationVersion)

export const canTriggerSpecialActionsOnStudy = (
  user: Pick<UserSession, 'environment' | 'organizationVersionId'>,
  study: {
    organizationVersion: { environment: Environment; parentId: string | null; parent: CourseAccess | null }
  },
) => {
  const isProfessor =
    isCourseEnvironment(user.environment) && !!study.organizationVersion.parent?.professorCourseSessions?.length
  const isStudyFromRightEnvAndOrga =
    study.organizationVersion.environment === user.environment &&
    study.organizationVersion.parentId === user.organizationVersionId

  return isProfessor && isStudyFromRightEnvAndOrga
}

const isStudyInCorrectionSpace = (
  user: Pick<UserSession, 'environment' | 'organizationVersionId'>,
  study: Parameters<typeof canTriggerSpecialActionsOnStudy>[1] & {
    organizationVersion: { id: string }
  },
  correctionOrganizationId: string | null,
) => canTriggerSpecialActionsOnStudy(user, study) && study.organizationVersion.id === correctionOrganizationId

export const canArchiveCorrectionStudy = (
  user: Parameters<typeof isStudyInCorrectionSpace>[0],
  study: Parameters<typeof isStudyInCorrectionSpace>[1],
  correctionOrganizationId: string | null,
  studyRole: StudyRole | null,
) => isStudyInCorrectionSpace(user, study, correctionOrganizationId) && studyRole === StudyRole.Validator

export const partitionCorrectionStudiesByArchive = <
  T extends Parameters<typeof isStudyInCorrectionSpace>[1] & {
    archived: boolean
  },
>(
  user: Parameters<typeof isStudyInCorrectionSpace>[0],
  studies: T[],
  correctionOrganizationId: string | null,
) =>
  studies.reduce<{ archived: T[]; active: T[] }>(
    (result, study) => {
      if (study.archived && isStudyInCorrectionSpace(user, study, correctionOrganizationId)) {
        result.archived.push(study)
      } else {
        result.active.push(study)
      }
      return result
    },
    { archived: [], active: [] },
  )
