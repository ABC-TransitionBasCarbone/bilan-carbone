'use client'

import EquivalentSection from '@/components/results/EquivalentSection'
import { STUDY_UNIT_VALUES } from '@abc-transitionbascarbone/common/utils/charts'
import { formatNumber } from '@abc-transitionbascarbone/common/utils/number'
import { Tab, Tabs, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import styles from '../SurveyCompletion.module.css'

interface Props {
  totalKg: number
}

type BannerTab = 'footprint' | 'equivalent'

const FootprintBanner = ({ totalKg }: Props) => {
  const t = useTranslations('survey.completion')
  const [activeTab, setActiveTab] = useState<BannerTab>('footprint')
  const totalT = totalKg / STUDY_UNIT_VALUES['T']
  // Use a rounded ceiling with a small headroom so the marker remains readable.
  const rangeMaxT = Math.max(10, Math.ceil((totalT * 1.2) / 10) * 10)
  const currentPercent = Math.max(0, Math.min(100, (totalT / rangeMaxT) * 100))

  return (
    <section className={`${styles.footprintBanner} p2 mb2`} data-testid="survey-completion-footprint-banner">
      <Typography variant="h4" className={styles.footprintBannerTitle}>
        {t('title')}
      </Typography>

      <Tabs
        value={activeTab}
        onChange={(_event, newValue: BannerTab) => setActiveTab(newValue)}
        className={styles.tabs}
        centered
      >
        <Tab value="footprint" label={t('banner.footprintTab')} />
        <Tab value="equivalent" label={t('banner.equivalentTab')} />
      </Tabs>

      {activeTab === 'footprint' && (
        <div className="pt1 pb1">
          <div className={`${styles.rangeBarTrack} relative`}>
            <div className={`${styles.rangeBarSpectrum} absolute`} />

            <div
              className={`${styles.rangeBarMarker} absolute flex-col align-center`}
              style={{ left: `${currentPercent}%` }}
            >
              <div className={styles.rangeBarDot} />
              <Typography className={styles.rangeCurrentValue}>{formatNumber(totalT, 1)}</Typography>
            </div>
          </div>

          <div className={`${styles.rangeAxis} justify-between align-center`}>
            <Typography className={styles.rangeAxisLabel}>{t('range.minLabel')}</Typography>
            <Typography className={styles.rangeLimitLabel}>{t('range.limitLabel')}</Typography>
            <Typography className={styles.rangeAxisLabel}>{t('range.maxLabel')}</Typography>
          </div>
        </div>
      )}

      {activeTab === 'equivalent' && (
        <div className={styles.bannerEquivalent}>
          <EquivalentSection averageFootprintKg={totalKg} />
        </div>
      )}
    </section>
  )
}

export default FootprintBanner
