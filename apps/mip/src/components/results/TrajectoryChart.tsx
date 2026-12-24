'use client'

import { formatMassKilograms } from '@abc-transitionbascarbone/common/publicodes/form'
import { STUDY_UNIT_VALUES } from '@abc-transitionbascarbone/common/utils/charts'
import { formatNumber } from '@abc-transitionbascarbone/common/utils/number'
import {
  calculateSimpleLinearTrajectory,
  getSnbcDefaultReductionRates,
  ReductionRates,
} from '@abc-transitionbascarbone/common/utils/trajectory'
import { LineChart } from '@mui/x-charts/LineChart'
import { useTranslations } from 'next-intl'
import { useMemo } from 'react'
import styles from './TrajectoryChart.module.css'

const CHECKPOINTS = [2030, 2040, 2050]

interface Props {
  currentValue: number
  reductionRates?: ReductionRates
}

const TrajectoryChart = ({ currentValue, reductionRates }: Props) => {
  const tPaceUnit = useTranslations('results.objective')
  const tUnit = useTranslations('study.results.units')
  const safeCurrentValue = Number.isFinite(currentValue) ? Math.max(0, currentValue) : 0
  const displayScale = safeCurrentValue < 1 ? STUDY_UNIT_VALUES['T'] : STUDY_UNIT_VALUES['K']
  const displayUnit = tPaceUnit('paceUnit', { unit: tUnit(safeCurrentValue < 1 ? 'K' : 'T') })
  const currentYear = new Date().getFullYear()

  const trajectoryPoints = useMemo(() => {
    const rates = reductionRates ?? getSnbcDefaultReductionRates(currentYear)
    return calculateSimpleLinearTrajectory(safeCurrentValue, currentYear, rates, CHECKPOINTS)
  }, [safeCurrentValue, currentYear, reductionRates])

  const xAxisData = useMemo(() => trajectoryPoints.map((p) => p.year.toString()), [trajectoryPoints])
  const seriesData = useMemo(() => trajectoryPoints.map((p) => p.value), [trajectoryPoints])

  const maxValue = useMemo(
    () => Math.max(1, Math.ceil(safeCurrentValue * displayScale * 1.1)) / displayScale,
    [safeCurrentValue, displayScale],
  )

  const xAxis = useMemo(
    () => [
      {
        scaleType: 'point' as const,
        data: xAxisData,
        tickLabelStyle: { fontSize: 11 },
      },
    ],
    [xAxisData],
  )

  const yAxis = useMemo(
    () => [
      {
        min: 0,
        max: maxValue,
        label: displayUnit,
        valueFormatter: (value: number) => formatNumber(value * displayScale, 1),
        tickNumber: 5,
        tickLabelStyle: { fontSize: 11 },
      },
    ],
    [maxValue, displayUnit, displayScale],
  )

  const series = useMemo(
    () => [
      {
        data: seriesData,
        label: displayUnit,
        curve: 'linear' as const,
        showMark: true,
        valueFormatter: (value: number | null) => {
          if (value === null) {
            return ''
          }

          const footprint = formatMassKilograms(value * STUDY_UNIT_VALUES['T'])
          const unitSeparatorIndex = footprint.lastIndexOf(' ')
          const footprintUnitKey = footprint.endsWith(' t') ? 'T' : 'K'
          return `${footprint.slice(0, unitSeparatorIndex)} ${tPaceUnit('paceUnit', {
            unit: tUnit(footprintUnitKey),
          })}`
        },
      },
    ],
    [seriesData, displayUnit, tPaceUnit, tUnit],
  )

  return (
    <div className={styles.wrapper}>
      <LineChart
        className={styles.chart}
        xAxis={xAxis}
        yAxis={yAxis}
        series={series}
        height={240}
        margin={{ top: 20, bottom: 40, left: 40, right: 20 }}
        hideLegend
      />
    </div>
  )
}

export default TrajectoryChart
