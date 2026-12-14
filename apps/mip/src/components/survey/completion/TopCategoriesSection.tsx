'use client'

import { CategoryResult } from '@/components/survey/completion/types'
import { formatFootprint } from '@/utils/footprint'
import { getCategoryClassSuffix } from '@abc-transitionbascarbone/common/publicodes/form'
import { Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import styles from '../SurveyCompletion.module.css'

interface Props {
  topCategories: CategoryResult[]
}

const TopCategoriesSection = ({ topCategories }: Props) => {
  const t = useTranslations('survey.completion')

  return (
    <section className="mb2" data-testid="survey-completion-top-categories">
      <Typography component="h2" variant="h6" className={styles.topCategoriesTitle}>
        {t('topCategories.title')}
      </Typography>

      <ol className={`${styles.topCategoryList} flex-col gapped1`}>
        {topCategories.map((category, index) => {
          const suffix = getCategoryClassSuffix(category.key)
          const toneClass = styles[`tone${suffix}`] ?? styles.toneDt

          return (
            <li key={category.key} className={`${styles.topCategoryItem} ${toneClass}`}>
              <Typography className={styles.topCategoryRank} aria-hidden="true">
                {index + 1}
              </Typography>
              <Typography className={styles.topCategoryName}>{category.titre}</Typography>
              <Typography className={styles.topCategoryValue}>{formatFootprint(category.valueKg).label}</Typography>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export default TopCategoriesSection
