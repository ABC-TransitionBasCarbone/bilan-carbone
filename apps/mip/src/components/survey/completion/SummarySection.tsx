'use client'

import { CategoryWithSubPosts } from '@/components/survey/completion/types'
import { formatFootprint } from '@/utils/footprint'
import { getCategoryClassSuffix } from '@abc-transitionbascarbone/common/publicodes/form'
import { ExpandMore } from '@mui/icons-material'
import { Accordion, AccordionDetails, AccordionSummary, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import styles from '../SurveyCompletion.module.css'

interface Props {
  categories: CategoryWithSubPosts[]
  totalKg: number
}

const SummarySection = ({ categories, totalKg }: Props) => {
  const t = useTranslations('survey.completion')
  const tUnit = useTranslations('study.results.units')
  const maxCategoryValue = Math.max(1, ...categories.map((category) => category.valueKg))

  return (
    <section className="mb2" data-testid="survey-completion-summary">
      <Typography variant="h6" className={styles.sectionTitle}>
        {t('summary.title')}
      </Typography>

      <div className="flex-col gapped1">
        {categories.map((category) => {
          const categoryFootprint = formatFootprint(category.valueKg)
          const categoryClassSuffix = getCategoryClassSuffix(category.key)
          const toneClass = styles[`tone${categoryClassSuffix}`] ?? styles.toneDt
          const summaryToneClass = styles[`summaryAccordion${categoryClassSuffix}`] ?? styles.summaryAccordionDt
          const categoryShare = totalKg > 0 ? Math.round((category.valueKg / totalKg) * 100) : 0

          return (
            <Accordion key={category.key} className={`${styles.summaryAccordion} ${summaryToneClass}`}>
              <AccordionSummary expandIcon={<ExpandMore />}>
                <div className={`${styles.summaryItem} gapped075`}>
                  <Typography className={styles.summaryIcon}>{category.icones}</Typography>
                  <Typography className={styles.summaryName}>{category.titre}</Typography>
                  <progress
                    className={`${styles.equalBarTrack} ${toneClass}`}
                    value={category.valueKg}
                    max={maxCategoryValue}
                    aria-hidden="true"
                  />
                  <Typography className={styles.summaryValue}>
                    {`${categoryFootprint.value} ${tUnit(categoryFootprint.unitKey)}`}
                  </Typography>
                  <Typography className={styles.summaryPercent}>{categoryShare} %</Typography>
                </div>
              </AccordionSummary>

              <AccordionDetails>
                {category.subPosts.length > 0 ? (
                  <div className="flex-col">
                    {category.subPosts.map((subPost) => {
                      const subPostFootprint = formatFootprint(subPost.valueKg)

                      return (
                        <div key={subPost.key} className={styles.libraryActionRow}>
                          <Typography className={styles.actionIcon}>{subPost.icones}</Typography>
                          <Typography className={styles.actionTitle}>{subPost.titre}</Typography>
                          <Typography className={styles.summaryValue}>
                            {`${subPostFootprint.value} ${tUnit(subPostFootprint.unitKey)}`}
                          </Typography>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <Typography className={styles.subPostsLabel}>{t('summary.noSubPosts')}</Typography>
                )}
              </AccordionDetails>
            </Accordion>
          )
        })}
      </div>
    </section>
  )
}

export default SummarySection
