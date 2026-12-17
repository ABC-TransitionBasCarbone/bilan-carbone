'use client'

import { PedagogySectionResult } from '@/components/survey/completion/types'
import { PEDAGOGY_RULES_PREFIX } from '@/lib/publicodes/mip-rules'
import { formatFootprint } from '@/utils/footprint'
import { getCategoryClassSuffix } from '@abc-transitionbascarbone/common/publicodes/form'
import { RULE_NAME_SEPARATOR } from '@abc-transitionbascarbone/common/publicodes/form/utils'
import { Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import styles from '../SurveyCompletion.module.css'

interface Props {
  topCategories: PedagogySectionResult[]
}

const TopCategoriesSection = ({ topCategories }: Props) => {
  const t = useTranslations('survey.completion')
  const tUnit = useTranslations('study.results.units')

  return (
    <section className="mb2" data-testid="survey-completion-top-categories">
      <Typography component="h2" variant="h6" className={styles.topCategoriesTitle}>
        {t('topCategories.title')}
      </Typography>

      <ol className={`${styles.topCategoryList} flex-col gapped1`}>
        {topCategories.map((category, index) => {
          const categoryFootprint = formatFootprint(category.valueKg)
          const categoryKey = category.key
            .slice(PEDAGOGY_RULES_PREFIX.length + RULE_NAME_SEPARATOR.length)
            .split(RULE_NAME_SEPARATOR)[0]
          const suffix = getCategoryClassSuffix(categoryKey)
          const toneClass = styles[`tone${suffix}`] ?? styles.toneDt

          return (
            <li key={category.key} className={`${styles.topCategoryItem} ${toneClass}`}>
              <Typography className={styles.topCategoryRank} aria-hidden="true">
                {index + 1}
              </Typography>
              <Typography className={styles.topCategoryName}>{category.titre}</Typography>
              <Typography className={styles.topCategoryValue}>
                {`${categoryFootprint.value} ${tUnit(categoryFootprint.unitKey)}`}
              </Typography>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export default TopCategoriesSection
