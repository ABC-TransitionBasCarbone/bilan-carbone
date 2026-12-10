'use client'

import EquivalentSection from '@/components/results/EquivalentSection'
import { getRangeLabelLeft } from '@/components/survey/completion/rangeLabel'
import { STUDY_UNIT_VALUES } from '@abc-transitionbascarbone/common/utils/charts'
import { formatNumber } from '@abc-transitionbascarbone/common/utils/number'
import { Tab, Tabs, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useLayoutEffect, useRef, useState } from 'react'
import styles from '../SurveyCompletion.module.css'

interface Props {
  totalKg: number
}

type BannerTab = 'footprint' | 'equivalent'
const RANGE_MAX_T = 12

const FootprintBanner = ({ totalKg }: Props) => {
  const t = useTranslations('survey.completion')
  const [activeTab, setActiveTab] = useState<BannerTab>('footprint')
  const totalT = totalKg / STUDY_UNIT_VALUES['T']
  const currentPercent = Math.max(0, Math.min(100, (totalT / RANGE_MAX_T) * 100))
  const markerPosition = Math.max(4, Math.min(96, currentPercent))
  const scoreColor =
    currentPercent < 50 ? 'var(--success-100)' : currentPercent < 75 ? 'var(--warning)' : 'var(--error-100)'
  const [labelLeft, setLabelLeft] = useState(0)
  const rangeBarRef = useRef<HTMLDivElement>(null)
  const currentValueRef = useRef<HTMLParagraphElement>(null)

  useLayoutEffect(() => {
    const rangeBar = rangeBarRef.current
    const currentValue = currentValueRef.current
    if (!rangeBar || !currentValue) {
      return
    }

    const updateLabelPosition = () => {
      const trackWidth = rangeBar.clientWidth
      setLabelLeft(getRangeLabelLeft((markerPosition / 100) * trackWidth, trackWidth, currentValue.offsetWidth))
    }

    const resizeObserver = new ResizeObserver(updateLabelPosition)
    resizeObserver.observe(rangeBar)
    resizeObserver.observe(currentValue)
    updateLabelPosition()

    return () => resizeObserver.disconnect()
  }, [activeTab, markerPosition])

  return (
    <section className={`${styles.footprintBanner} mb2`} data-testid="survey-completion-footprint-banner">
      <Tabs
        value={activeTab}
        onChange={(_event, newValue: BannerTab) => setActiveTab(newValue)}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        className={styles.tabs}
      >
        <Tab value="footprint" label={t('banner.footprintTab')} />
        <Tab value="equivalent" label={t('banner.equivalentTab')} />
      </Tabs>

      {activeTab === 'footprint' && (
        <div className={`${styles.rangeChart} p2`}>
          <div
            className={`${styles.rangeBarTrack} relative`}
            ref={rangeBarRef}
            role="meter"
            aria-label={t('title')}
            aria-valuemin={0}
            aria-valuemax={RANGE_MAX_T}
            aria-valuenow={Math.max(0, Math.min(RANGE_MAX_T, totalT))}
            aria-valuetext={`${formatNumber(totalT, 1)} tCO₂e`}
          >
            <div className={`${styles.rangeAxis} justify-between align-center`}>
              <Typography className={styles.rangeAxisLabel}>{t('range.minLabel')}</Typography>
              <Typography className={styles.rangeAxisLabel}>{t('range.maxLabel')}</Typography>
            </div>
            <div className={`${styles.rangeBarSpectrum} absolute`} aria-hidden="true" />

            <div
              className={`${styles.rangeBarMarker} absolute flex-col align-center`}
              style={{ left: `${markerPosition}%`, color: scoreColor }}
              aria-hidden="true"
            >
              <div className={styles.rangeBarDot} />
            </div>
            <Typography
              ref={currentValueRef}
              className={styles.rangeCurrentValue}
              style={{ left: `${labelLeft}px`, transform: 'none' }}
              aria-hidden="true"
            >
              {formatNumber(totalT, 1)} <span>tCO₂e</span>
            </Typography>
          </div>
        </div>
      )}

      {activeTab === 'equivalent' && (
        <div className={styles.bannerEquivalent} data-testid="survey-completion-equivalent">
          <EquivalentSection footprintKg={totalKg} />
        </div>
      )}
    </section>
  )
}

export default FootprintBanner
