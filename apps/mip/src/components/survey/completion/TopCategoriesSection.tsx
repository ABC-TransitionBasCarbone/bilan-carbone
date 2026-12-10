'use client'

import { CategoryResult } from '@/components/survey/completion/types'
import { formatMassKilograms, getCategoryClassSuffix } from '@abc-transitionbascarbone/common/publicodes/form'
import { Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import styles from '../SurveyCompletion.module.css'

interface Props {
  topCategories: CategoryResult[]
  totalKg: number
}

const TopCategoriesSection = ({ topCategories, totalKg }: Props) => {
  const t = useTranslations('survey.completion')

  return (
    <section className="mb2" data-testid="survey-completion-top-categories">
      <Typography variant="h6" className={styles.sectionTitle}>
        {t('topCategories.title')}
      </Typography>

      <div className="flex-col gapped075">
        {topCategories.map((category, index) => {
          const suffix = getCategoryClassSuffix(category.key)
          const toneClass = styles[`tone${suffix}`] ?? styles.toneDt
          const share = totalKg > 0 ? Math.round((category.valueKg / totalKg) * 100) : 0

          return (
            <div key={category.key} className={`${styles.topCategoryItem} ${toneClass}`}>
              <Typography className={styles.topCategoryRank}>{index + 1}</Typography>
              <Typography className={styles.topCategoryIcon}>{category.icones}</Typography>
              <Typography className={styles.topCategoryName}>{category.titre}</Typography>
              <div className={styles.topCategoryMetrics}>
                <Typography className={styles.topCategoryValue}>{formatMassKilograms(category.valueKg)}</Typography>
                <Typography className={styles.topCategoryPercent}>{share} %</Typography>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default TopCategoriesSection
