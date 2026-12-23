'use client'

import TrajectoryChart from '@/components/results/TrajectoryChart'
import InformationDescription from '@/components/survey/completion/InformationDescription'
import type { InformationContent } from '@/lib/publicodes/mip-rules'
import { formatMassKilograms } from '@abc-transitionbascarbone/common/publicodes/form'
import { STUDY_UNIT_VALUES } from '@abc-transitionbascarbone/common/utils/charts'
import {
  calculateSimpleLinearTrajectory,
  getSnbcDefaultReductionRates,
  ReductionRates,
} from '@abc-transitionbascarbone/common/utils/trajectory'
import { Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import styles from '../SurveyCompletion.module.css'

interface Props {
  totalKg: number
  information: InformationContent | null
  /** Optional company-provided yearly reduction rates. Defaults to SNBC-inspired rates (~88% by 2050). */
  reductionRates?: ReductionRates
}

const TransitionEncart = ({ totalKg, information, reductionRates }: Props) => {
  const t = useTranslations('survey.completion')
  const tPaceUnit = useTranslations('results.objective')
  const tUnit = useTranslations('study.results.units')
  const totalT = totalKg / STUDY_UNIT_VALUES['T']
  const currentYear = new Date().getFullYear()
  const endYear = 2050
  const rates = reductionRates ?? getSnbcDefaultReductionRates(currentYear)
  const trajectory = calculateSimpleLinearTrajectory(totalT, currentYear, rates, [2030, 2040, endYear])
  const endT = trajectory.find((point) => point.year === endYear)?.value ?? totalT
  const startFootprint = formatMassKilograms(totalKg)
  const startUnitKey = startFootprint.endsWith(' t') ? 'T' : 'K'
  const endFootprint = formatMassKilograms(endT * STUDY_UNIT_VALUES['T'])
  const endUnitKey = endFootprint.endsWith(' t') ? 'T' : 'K'

  return (
    <section className="mb2" data-testid="survey-completion-transition-encart">
      <div className={styles.transitionEncart}>
        <div className={styles.transitionHeader}>
          <Typography component="h2" className={styles.transitionTitle}>
            {t('transition.title')}
          </Typography>
          <Typography className={styles.transitionDescription}>
            {t(reductionRates ? 'transition.companyContext' : 'transition.context')}
          </Typography>
        </div>

        <div className={`${styles.transitionBody} p15`}>
          <div className="flex-col gapped075">
            <Typography className={styles.transitionMetricLabel}>
              {t('transition.startLabel', { year: currentYear })}
            </Typography>
            <Typography className={styles.transitionMetricValue}>
              {`${startFootprint.slice(0, startFootprint.lastIndexOf(' '))} ${tPaceUnit('paceUnit', {
                unit: tUnit(startUnitKey),
              })}`}
            </Typography>

            <Typography className={styles.transitionMetricLabel}>
              {t('transition.endLabel', { year: endYear })}
            </Typography>
            <Typography className={styles.transitionMetricValue}>
              {`${endFootprint.slice(0, endFootprint.lastIndexOf(' '))} ${tPaceUnit('paceUnit', {
                unit: tUnit(endUnitKey),
              })}`}
            </Typography>
          </div>
          <TrajectoryChart currentValue={totalT} reductionRates={reductionRates} />
          {information?.description && (
            <div className={`${styles.informationCard} ${styles.transitionInformation}`}>
              <InformationDescription
                description={information.description}
                liens={information.liens}
                ruleKey={information.key}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

export default TransitionEncart
