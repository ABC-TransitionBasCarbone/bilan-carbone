'use client'

import { StudyResultUnit } from '@abc-transitionbascarbone/common/db/enums'
import { BarChart, PieChart } from '@abc-transitionbascarbone/common/ui'
import { BasicTypeCharts } from '@abc-transitionbascarbone/common/utils/charts'
import { formatNumber } from '@abc-transitionbascarbone/common/utils/number'
import { Typography } from '@mui/material'
import classNames from 'classnames'
import { useFormatter, useTranslations } from 'next-intl'
import styles from './ChartsSection.module.css'
import MipPieArcLabel from './MipPieArcLabel'

interface Props {
  chartItems: BasicTypeCharts[]
}

const ChartsSection = ({ chartItems }: Props) => {
  const t = useTranslations('results')
  const format = useFormatter()

  return (
    <section className="mb2">
      <Typography variant="h6" className="mb1">
        {t('charts.title')}
      </Typography>
      <div className={classNames(styles.chartsGrid, 'gapped1')}>
        <BarChart
          results={chartItems}
          resultsUnit={StudyResultUnit.T}
          title={t('charts.barTitle')}
          showLegend={false}
          type="post"
          tooltipValueFormatter={(value) =>
            t('charts.postDetail', {
              tco2e: format.number(value ?? 0, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
            })
          }
        />
        <PieChart
          resultsUnit={StudyResultUnit.T}
          showTitle
          title={t('charts.pieTitle')}
          showLabelsOnPie
          displayAsPercentage
          skipAnimation
          slots={{ pieArcLabel: MipPieArcLabel }}
          results={chartItems}
          type="post"
          tooltipValueFormatter={({ percentage }) =>
            t('charts.postDetailHoverPercent', {
              percent: formatNumber(percentage, 1),
            })
          }
        />
      </div>
    </section>
  )
}

export default ChartsSection
