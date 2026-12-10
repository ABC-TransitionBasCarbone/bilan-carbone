import { getOrganizationVersionWithSitesById } from '@/db/organization'
import type { MinimalStudyForRights } from '@/db/study'
import { getUserApplicationSettings } from '@/db/user'
import DynamicStudyRights from '@/environments/core/study/DynamicStudyRights'
import { canUpgradeSourceVersion } from '@/services/permissions/study'
import { getEmissionFactorImportVersions } from '@/services/serverFunctions/emissionFactor'
import { getStudy, getStudySitesList, NEWGetAccountRoleOnStudyWithId } from '@/services/serverFunctions/study'
import { defaultCAUnit } from '@/utils/number'
import { hasEditionRights } from '@/utils/study'
import NotFound from '@abc-transitionbascarbone/common/components/pages/NotFound'
import { isCourseEnvironment } from '@abc-transitionbascarbone/common/utils/environments'
import { UserSession } from 'next-auth'
import { getTranslations } from 'next-intl/server'
import Breadcrumbs from '../breadcrumbs/Breadcrumbs'

interface Props {
  user: UserSession
  minimalStudy: MinimalStudyForRights
}

const StudyRightsPage = async ({ user, minimalStudy }: Props) => {
  const tNav = await getTranslations('nav')

  const userRoleOnStudy = await NEWGetAccountRoleOnStudyWithId(user, minimalStudy.id)
  if (!userRoleOnStudy.success || !userRoleOnStudy.data) {
    return <NotFound />
  }

  const editionDisabled = !hasEditionRights(userRoleOnStudy.data)

  let canUpgradeVersions = true
  if (isCourseEnvironment(user.environment) && !editionDisabled) {
    const study = await getStudy(minimalStudy.id)
    if (!study.success || !study.data) {
      console.error('StudyRightsPage: failed to load study for emission factor version permissions', {
        studyId: minimalStudy.id,
      })
      return <NotFound />
    }
    canUpgradeVersions = await canUpgradeSourceVersion(user, study.data)
  }

  const caUnit = (await getUserApplicationSettings(user.accountId))?.caUnit || defaultCAUnit

  const organizationVersion = await getOrganizationVersionWithSitesById(minimalStudy.organizationVersion.id)

  const emissionFactorImportVersionRes = await getEmissionFactorImportVersions(true)
  if (!emissionFactorImportVersionRes.success) {
    console.error('Failed to fetch emission factor import versions')
    return <NotFound />
  }

  const studySites = await getStudySitesList(minimalStudy.id)
  if (!studySites.success || !studySites.data) {
    return <NotFound />
  }

  return (
    <>
      <Breadcrumbs
        current={tNav('studyRights')}
        links={[
          { label: tNav('home'), link: '/' },
          minimalStudy.organizationVersion.parentId
            ? {
                label: minimalStudy.organizationVersion.organization.name,
                link: `/organisations/${minimalStudy.organizationVersion.id}`,
              }
            : undefined,
          { label: minimalStudy.name, link: `/etudes/${minimalStudy.id}` },
        ].filter((link) => link !== undefined)}
      />

      <DynamicStudyRights
        user={user}
        study={minimalStudy}
        editionDisabled={editionDisabled}
        canUpgradeVersions={canUpgradeVersions}
        userRoleOnStudy={userRoleOnStudy.data}
        emissionFactorSources={emissionFactorImportVersionRes.data}
        caUnit={caUnit}
        organizationVersion={organizationVersion}
        studySites={studySites.data}
      />
    </>
  )
}

export default StudyRightsPage
