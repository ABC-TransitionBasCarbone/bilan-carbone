import { isOrganizationVersionCR } from '@/db/organization'
import type { FullStudy } from '@/db/study'
import { getUserApplicationSettings } from '@/db/user'
import { canDeleteStudy, canDuplicateStudy, getEnvironmentsForDuplication } from '@/services/permissions/study'
import { canArchiveCorrectionStudy } from '@/services/permissions/study.utils'
import { getCorrectionOrganizationId } from '@/services/serverFunctions/archiveCorrection'
import { getAccountRoleOnStudy } from '@/utils/study'
import { isCourseEnvironment } from '@abc-transitionbascarbone/common/utils/environments'
import { UserSession } from 'next-auth'
import { getTranslations } from 'next-intl/server'
import Breadcrumbs from '../breadcrumbs/Breadcrumbs'
import StudyDetails from '../study/StudyDetails'

interface Props {
  study: FullStudy
  user: UserSession
}

const StudyPage = async ({ study, user }: Props) => {
  const tNav = await getTranslations('nav')
  const [canDelete, canDuplicate, duplicableEnvironments, settings, userOrgIsCR, correctionOrganizationResponse] =
    await Promise.all([
      canDeleteStudy(study.id),
      canDuplicateStudy(study.id),
      getEnvironmentsForDuplication(study.id),
      getUserApplicationSettings(user.accountId),
      isOrganizationVersionCR(user.organizationVersionId),
      isCourseEnvironment(user.environment) ? getCorrectionOrganizationId() : null,
    ])

  if (correctionOrganizationResponse && !correctionOrganizationResponse.success) {
    throw new Error(correctionOrganizationResponse.errorMessage)
  }
  const correctionOrganizationId = correctionOrganizationResponse?.data ?? null

  return (
    <>
      <Breadcrumbs
        current={study.name}
        links={[
          { label: tNav('home'), link: '/' },
          study.organizationVersion.isCR
            ? {
                label: study.organizationVersion.organization.name,
                link: `/organisations/${study.organizationVersion.id}`,
              }
            : undefined,
        ].filter((link) => link !== undefined)}
      />
      <StudyDetails
        user={user}
        study={study}
        canArchive={canArchiveCorrectionStudy(
          user,
          study,
          correctionOrganizationId,
          getAccountRoleOnStudy(user, study),
        )}
        canDeleteStudy={canDelete}
        canDuplicateStudy={canDuplicate}
        duplicableEnvironments={duplicableEnvironments}
        validatedOnly={settings.validatedEmissionSourcesOnly}
        organizationVersionId={userOrgIsCR ? study.organizationVersionId : null}
      />
    </>
  )
}

export default StudyPage
