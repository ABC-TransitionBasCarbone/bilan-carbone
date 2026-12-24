import { StudyCardItem } from '@/db/study'
import { isTilt } from '@/services/permissions/environment'
import { canCreateAStudy } from '@/services/permissions/study'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { Accordion, AccordionDetails, AccordionSummary } from '@mui/material'
import { UserSession } from 'next-auth'
import { getTranslations } from 'next-intl/server'
import Studies from './Studies'
import styles from './Studies.module.css'
import StudyCard from './card/StudyCard'

interface Props {
  user: UserSession
  advancedStudies: StudyCardItem[]
  simplifiedStudies: StudyCardItem[]
  collaborationStudies: StudyCardItem[]
  archivedStudies: StudyCardItem[]
  correctionOrganizationId: string | null
  displaySimplifiedStudies: boolean
  activeLicence: boolean
  creationUrl: string
  creationUrlSimplified: string
  organizationVersionId?: string
  isCR?: boolean
}

const StudiesList = async ({
  user,
  advancedStudies,
  simplifiedStudies,
  collaborationStudies,
  archivedStudies,
  correctionOrganizationId,
  displaySimplifiedStudies,
  activeLicence,
  creationUrl,
  creationUrlSimplified,
  organizationVersionId,
  isCR,
}: Props) => {
  const t = await getTranslations('study')
  return (
    <>
      {!!advancedStudies.length && (
        <Studies
          studies={advancedStudies}
          canAddStudy={(await canCreateAStudy(user)) && !isCR && activeLicence}
          creationUrl={creationUrl}
          user={user}
          collaborations={!organizationVersionId && isCR}
          correctionOrganizationId={correctionOrganizationId}
        />
      )}
      {displaySimplifiedStudies && !!simplifiedStudies.length && (
        <Studies
          studies={simplifiedStudies}
          canAddStudy={(await canCreateAStudy(user, true)) && !isCR && activeLicence}
          creationUrl={creationUrlSimplified}
          user={user}
          collaborations={!organizationVersionId && isCR}
          correctionOrganizationId={correctionOrganizationId}
          simplified
          showBetaBanner={isTilt(user.environment) && displaySimplifiedStudies}
        />
      )}
      {!!collaborationStudies.length && (
        <Studies
          studies={collaborationStudies}
          canAddStudy={false}
          user={user}
          collaborations
          correctionOrganizationId={correctionOrganizationId}
        />
      )}
      {!!archivedStudies.length && (
        <div className="main-container">
          <Accordion className={styles.archivedStudies} disableGutters elevation={0} square>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              {t('archivedStudies')} ({archivedStudies.length})
            </AccordionSummary>
            <AccordionDetails>
              <ul className={styles.grid}>
                {archivedStudies.map((study) => (
                  <StudyCard
                    key={study.id}
                    study={study}
                    user={user}
                    simplified={study.simplified}
                    correctionOrganizationId={correctionOrganizationId}
                  />
                ))}
              </ul>
            </AccordionDetails>
          </Accordion>
        </div>
      )}
    </>
  )
}

export default StudiesList
