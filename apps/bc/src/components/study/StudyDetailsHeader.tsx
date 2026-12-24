'use client'

import type { FullStudy } from '@/db/study'
import { canTriggerSpecialActionsOnStudy } from '@/services/permissions/study.utils'
import { getAccountRoleOnStudy } from '@/utils/study'
import Block from '@abc-transitionbascarbone/common/components/base/Block'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import LockIcon from '@mui/icons-material/Lock'
import LockOpenIcon from '@mui/icons-material/LockOpen'
import { UserSession } from 'next-auth'
import { useFormatter, useTranslations } from 'next-intl'
import styles from './StudyDetailsHeader.module.css'
import StudyManagementActions from './StudyManagementActions'
import StudyCorrectionActions from './buttons/StudyCorrectionActions'
import SelectStudySite from './site/SelectStudySite'

interface Props {
  study: FullStudy
  organizationVersionId: string | null
  canDeleteStudy?: boolean
  canDuplicateStudy?: boolean
  duplicableEnvironments: Environment[]
  studySite: string
  user: UserSession
  setSite: (site: string) => void
  canArchive: boolean
}

const StudyDetailsHeader = ({
  study,
  organizationVersionId,
  canDeleteStudy,
  canDuplicateStudy,
  duplicableEnvironments,
  studySite,
  user,
  setSite,
  canArchive,
}: Props) => {
  const format = useFormatter()
  const tExport = useTranslations('exports')
  const userRole = getAccountRoleOnStudy(user, study)

  if (!userRole) {
    return null
  }

  return (
    <StudyManagementActions
      study={study}
      organizationVersionId={organizationVersionId}
      canDeleteStudy={canDeleteStudy}
      canDuplicateStudy={canDuplicateStudy}
      duplicableEnvironments={duplicableEnvironments}
      userRole={userRole}
      siteId={studySite}
    >
      {(actions) => (
        <Block
          title={study.name}
          as="h2"
          icon={study.isPublic ? <LockOpenIcon /> : <LockIcon />}
          actions={actions}
          description={
            <div className={styles.studyInfo}>
              <p>
                {format.dateTime(study.startDate, { year: 'numeric', day: 'numeric', month: 'long' })} -{' '}
                {format.dateTime(study.endDate, { year: 'numeric', day: 'numeric', month: 'long' })}
              </p>
              {study.exports && study.exports.types.length > 0 && (
                <p>
                  {tExport('title')} {study.exports.types.join(', ')}
                </p>
              )}
            </div>
          }
          rightComponent={
            <div className="flex align-center gapped1">
              <SelectStudySite sites={study.sites} defaultValue={studySite} setSite={setSite} />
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
        />
      )}
    </StudyManagementActions>
  )
}

export default StudyDetailsHeader
