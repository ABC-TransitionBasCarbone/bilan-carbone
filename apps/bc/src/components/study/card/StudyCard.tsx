import ProgressBar from '@/components/base/ProgressBar'
import { StudyCardItem } from '@/db/study'
import { hasAccessToEmissionSourceValidation, hasRoleOnStudy } from '@/services/permissions/environment'
import {
  canArchiveCorrectionStudy,
  canTriggerSpecialActionsOnStudy as userCanTriggerSpecialActionsOnStudy,
} from '@/services/permissions/study.utils'
import { getAccountRoleOnStudy, getDisplayedRoleOnStudy } from '@/utils/study'
import Box from '@abc-transitionbascarbone/common/components/base/Box'
import { Button } from '@abc-transitionbascarbone/common/ui'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import PersonOutlineIcon from '@mui/icons-material/PersonOutline'
import classNames from 'classnames'
import { UserSession } from 'next-auth'
import { getTranslations } from 'next-intl/server'
import GlossaryIconModal from '../../modals/GlossaryIconModal'
import StudyCorrectionActions from '../buttons/StudyCorrectionActions'
import styles from './StudyCard.module.css'
import StudyName from './StudyName'

interface Props {
  study: StudyCardItem
  user: UserSession
  simplified?: boolean
  correctionOrganizationId?: string | null
}

const StudyCard = async ({ study, user, simplified, correctionOrganizationId = null }: Props) => {
  const t = await getTranslations('study')
  const { id, name, validatedSources } = study

  const showRoleInChip = hasRoleOnStudy(user.environment)
  const accountRoleOnStudy = getDisplayedRoleOnStudy(user, study)
  const canTriggerSpecialActionsOnStudy = userCanTriggerSpecialActionsOnStudy(user, study)

  if (!accountRoleOnStudy) {
    return null
  }

  const percent = validatedSources.validated
    ? Math.floor((validatedSources.validated / validatedSources.total) * 100)
    : 0

  return (
    <li data-testid="study" className="flex">
      <Box className={classNames(styles.card, 'flex-col grow w100')}>
        <div className={canTriggerSpecialActionsOnStudy ? styles.actionsHeader : 'justify-center'}>
          <StudyName studyId={id} name={name} role={showRoleInChip ? accountRoleOnStudy : null} clickable />
          {canTriggerSpecialActionsOnStudy && (
            <StudyCorrectionActions
              studyId={id}
              isCorrection={!!study.sourceTemplateStudyId}
              archived={study.archived}
              canArchive={canArchiveCorrectionStudy(
                user,
                study,
                correctionOrganizationId,
                getAccountRoleOnStudy(user, study),
              )}
            />
          )}
        </div>
        <p className={classNames(styles.student, 'align-center')} data-testid="study-student">
          <PersonOutlineIcon aria-hidden="true" />
          {t('createdBy')}
          {study.createdBy.user.firstName} {study.createdBy.user.lastName}
        </p>
        {hasAccessToEmissionSourceValidation(user.environment, simplified) && (
          <Box>
            <p className="mb1 align-center">
              {customRich(t, 'validatedSources', {
                validated: validatedSources.validated,
                total: validatedSources.total,
                data: (children) => (
                  <span className={classNames(styles.validated, 'mr-4', { [styles.success]: percent === 100 })}>
                    {children}
                  </span>
                ),
              })}
              <GlossaryIconModal
                title="validatedOnly"
                className={`ml-2 ${styles.helpIcon}`}
                iconLabel="information"
                label="study-card"
                tModal="study"
              >
                {t('validatedOnlyDescription')}
              </GlossaryIconModal>
            </p>
            <ProgressBar
              value={percent}
              barClass={classNames(styles.progressBar, { [styles.success]: percent === 100 })}
            />
          </Box>
        )}
        <div className="justify-end">
          <Button
            href={`/etudes/${id}${accountRoleOnStudy === 'Contributor' ? '/contributeur' : ''}`}
            data-testid="study-link"
          >
            {t(simplified ? 'seeSimplified' : 'see')}
          </Button>
        </div>
      </Box>
    </li>
  )
}

export default StudyCard
