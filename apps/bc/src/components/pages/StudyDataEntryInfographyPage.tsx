'use client'

import type { FullStudy } from '@/db/study'
import { canTriggerSpecialActionsOnStudy } from '@/services/permissions/study.utils'
import Block from '@abc-transitionbascarbone/common/components/base/Block'
import { Environment, StudyRole } from '@abc-transitionbascarbone/common/db/enums'
import { UserSession } from 'next-auth'
import { useTranslations } from 'next-intl'
import Breadcrumbs from '../breadcrumbs/Breadcrumbs'
import StudyManagementActions from '../study/StudyManagementActions'
import StudyCorrectionActions from '../study/buttons/StudyCorrectionActions'
import AllPostsInfographyContainer from '../study/infography/AllPostsInfographyContainer'
import SelectStudySite from '../study/site/SelectStudySite'
import useStudySite from '../study/site/useStudySite'

interface Props {
  study: FullStudy
  userRole: StudyRole
  user: UserSession
  canDeleteStudy?: boolean
  canDuplicateStudy?: boolean
  duplicableEnvironments: Environment[]
  organizationVersionId: string | null
  canArchive: boolean
}

const StudyDataEntryInfographyPage = ({
  study,
  userRole,
  user,
  canDeleteStudy,
  canDuplicateStudy,
  duplicableEnvironments,
  organizationVersionId,
  canArchive,
}: Props) => {
  const tNav = useTranslations('nav')
  const tStudyNav = useTranslations('study.navigation')
  const { siteId, studySiteId, setSite } = useStudySite(study)

  return (
    <>
      <Breadcrumbs
        current={tStudyNav('dataEntry')}
        links={[
          { label: tNav('home'), link: '/' },
          study.organizationVersion.isCR
            ? {
                label: study.organizationVersion.organization.name,
                link: `/organisations/${study.organizationVersion.id}`,
              }
            : undefined,

          { label: study.name, link: `/etudes/${study.id}` },
        ].filter((link) => link !== undefined)}
      />
      <StudyManagementActions
        study={study}
        organizationVersionId={organizationVersionId}
        canDeleteStudy={canDeleteStudy}
        canDuplicateStudy={canDuplicateStudy}
        duplicableEnvironments={duplicableEnvironments}
        userRole={userRole}
        siteId={siteId}
      >
        {(studyActions) => (
          <Block
            title={tStudyNav('dataEntry')}
            as="h2"
            actions={[...(studyActions ?? [])]}
            rightComponent={
              <div className="flex align-center gapped1">
                <SelectStudySite sites={study.sites} defaultValue={siteId} setSite={setSite} showAllOption={false} />
                {canTriggerSpecialActionsOnStudy(user, study) && (
                  <StudyCorrectionActions
                    studyId={study.id}
                    isCorrection={!!study.sourceTemplateStudyId}
                    archived={study.archived}
                    canArchive={canArchive}
                  />
                )}
              </div>
            }
          >
            <AllPostsInfographyContainer study={study} studySiteId={studySiteId} siteId={siteId} />
          </Block>
        )}
      </StudyManagementActions>
    </>
  )
}

export default StudyDataEntryInfographyPage
