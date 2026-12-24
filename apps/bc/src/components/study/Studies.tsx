import { StudyCardItem } from '@/db/study'
import { getFeedbackFormUrl } from '@/utils/ressources'
import Block, { type Action } from '@abc-transitionbascarbone/common/components/base/Block'
import LinkButton from '@abc-transitionbascarbone/common/components/base/LinkButton'
import { isCourseEnvironment } from '@abc-transitionbascarbone/common/utils/environments'
import AddIcon from '@mui/icons-material/Add'
import { Box } from '@mui/material'
import { UserSession } from 'next-auth'
import { getTranslations } from 'next-intl/server'
import dynamic from 'next/dynamic'
import styles from './Studies.module.css'
import StudyCard from './card/StudyCard'

const BetaBanner = dynamic(() => import('@/components/base/BetaBanner/BetaBanner'), {
  ssr: true,
})

interface Props {
  studies: StudyCardItem[]
  canAddStudy: boolean
  creationUrl?: string
  user: UserSession
  collaborations?: boolean
  simplified?: boolean
  showBetaBanner?: boolean
  correctionOrganizationId?: string | null
}

const Studies = async ({
  studies,
  canAddStudy,
  creationUrl,
  user,
  collaborations,
  simplified,
  showBetaBanner,
  correctionOrganizationId = null,
}: Props) => {
  const t = await getTranslations('study')
  const tResults = await getTranslations('study.results')
  const tFeedback = await getTranslations('feedback')
  const feedbackButtonLabel = tResults.has('feedback.button') ? tResults('feedback.button') : tFeedback('answer')
  const feedbackFormUrl = isCourseEnvironment(user.environment) ? null : await getFeedbackFormUrl(user.environment)
  const tCourse = isCourseEnvironment(user.environment) ? await getTranslations('courseSessions') : null

  let title = ''
  if (tCourse) {
    title = tCourse('studies')
  } else if (collaborations) {
    title = t('myCollaborations')
  } else if (simplified) {
    title = t('mySimplifiedStudies')
  } else {
    title = t('myStudies')
  }

  const actions: Action[] = [
    ...(feedbackFormUrl
      ? [
          {
            actionType: 'node' as const,
            node: (
              <LinkButton
                data-testid="feedback-form-link-home"
                href={feedbackFormUrl}
                color="primary"
                variant="outlined"
                size="large"
                target="_blank"
                rel="noreferrer noopener"
              >
                {feedbackButtonLabel}
              </LinkButton>
            ),
          },
        ]
      : []),
    ...(canAddStudy
      ? [
          {
            actionType: 'link' as const,
            href: creationUrl,
            color: 'secondary' as const,
            variant: 'outlined' as const,
            ['data-testid']: 'new-study',
            children: (
              <>
                <AddIcon />
                {t(simplified ? 'createSimplified' : 'create')}
              </>
            ),
          },
        ]
      : []),
  ]

  return (
    <Block title={title} data-testid="home-studies" actions={actions.length ? actions : undefined}>
      {showBetaBanner && <BetaBanner />}
      <Box className="flex-col grow">
        {!studies.length && tCourse && <p role="status">{tCourse('empty')}</p>}
        {studies.length > 0 && (
          <ul className={styles.grid}>
            {studies.map((study) => (
              <StudyCard
                key={study.id}
                study={study}
                user={user}
                simplified={simplified ?? study.simplified}
                correctionOrganizationId={correctionOrganizationId}
              />
            ))}
          </ul>
        )}
      </Box>
    </Block>
  )
}

export default Studies
