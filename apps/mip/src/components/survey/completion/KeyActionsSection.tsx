'use client'

import InformationDescription from '@/components/survey/completion/InformationDescription'
import { PedagogySectionResult } from '@/components/survey/completion/types'
import { formatFootprint } from '@/utils/footprint'
import { Card, CardContent, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import styles from '../SurveyCompletion.module.css'

interface Props {
  sections: PedagogySectionResult[]
  totalKg: number
}

const KeyActionsSection = ({ sections, totalKg }: Props) => {
  const t = useTranslations('survey.completion')
  const tUnit = useTranslations('study.results.units')

  if (sections.length === 0) {
    return null
  }

  return (
    <section className="mb2" data-testid="survey-completion-actions">
      <Typography variant="h6" className={styles.sectionTitle}>
        {t('actions.title')}
      </Typography>
      <Typography className={styles.informationDescription}>{t('actions.description')}</Typography>

      <div className="flex-col gapped1 mt1">
        {sections.map((section, index) => {
          const sectionShare = totalKg > 0 ? Math.round((section.valueKg / totalKg) * 100) : 0

          return (
            <Card key={section.key} className={styles.keyCategoryCard} data-testid={`pedagogy-section-${section.key}`}>
              <CardContent className="p125">
                <div className="align-center gapped075 mb1">
                  <Typography className={styles.categoryRankBadge}>{index + 1}</Typography>
                  <Typography className={styles.categoryEmoji}>{section.icones}</Typography>
                  <Typography className={styles.keyCategoryTitle}>{section.titre}</Typography>
                  <Typography className={styles.categoryPercent}>{sectionShare} %</Typography>
                </div>

                <div className="flex-col gapped075">
                  {section.actions.length === 0 && (
                    <Typography className={styles.informationDescription}>{t('actions.empty')}</Typography>
                  )}
                  {section.actions.map((action) => {
                    const actionFootprint = formatFootprint(action.savingsKg)

                    return (
                      <div key={action.key} className={styles.actionRow}>
                        <Typography className={styles.actionIcon}>{action.icones}</Typography>
                        {action.description ? (
                          <details>
                            <summary className={`${styles.actionTitle} ${styles.actionToggle}`}>{action.titre}</summary>
                            <InformationDescription description={action.description} />
                          </details>
                        ) : (
                          <Typography className={styles.actionTitle}>{action.titre}</Typography>
                        )}
                        <Typography className={styles.actionImpact}>
                          {`${actionFootprint.value} ${tUnit(actionFootprint.unitKey)}`}
                        </Typography>
                      </div>
                    )
                  })}
                </div>

                {section.informations.length > 0 && (
                  <div className="flex-col gapped075 mt1">
                    {section.informations.map((information) => (
                      <div
                        key={information.key}
                        className={styles.informationCard}
                        data-testid={`pedagogy-information-${information.key}`}
                      >
                        <div className="align-center gapped025">
                          <Typography className={styles.actionIcon}>{information.icones}</Typography>
                          <Typography className={styles.informationTitle}>{information.titre}</Typography>
                        </div>
                        <InformationDescription description={information.description} />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
    </section>
  )
}

export default KeyActionsSection
