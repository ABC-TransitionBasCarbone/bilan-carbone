'use client'

import { isExportDisabled } from '@/constants/survey'
import { exportSurveyResponsesToXlsx } from '@/services/serverFunctions/survey'
import { SurveyResults } from '@/types/results.types'
import { getSurveyCategoryColors } from '@/utils/downloadXlsx'
import { getResultsForEntity } from '@/utils/survey'
import { StudyResultUnit } from '@abc-transitionbascarbone/common/db/enums'
import { useToast } from '@abc-transitionbascarbone/common/ui'
import { BasicTypeCharts } from '@abc-transitionbascarbone/common/utils/charts'
import { downloadFile } from '@abc-transitionbascarbone/common/utils/download'
import { Print } from '@mui/icons-material'
import DownloadIcon from '@mui/icons-material/Download'
import { Button, Tooltip, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import ChartsSection from './ChartsSection'
import EntityFilterSection from './EntityFilterSection'
import KeyStatsSection from './KeyStatsSection'
import styles from './ResultsDashboard.module.css'
import StatsSection from './StatsSection'

interface Props {
  results: SurveyResults
}

const ResultsDashboard = ({ results }: Props) => {
  const t = useTranslations('results')
  const { showErrorToast } = useToast()
  const [selectedEntity, setSelectedEntity] = useState('all')

  const filtered = getResultsForEntity(results, selectedEntity)

  const chartItems = filtered.categories.map(
    (c) =>
      ({
        post: c.key,
        label: t(`categories.${c.key}`),
        value: c.value,
        color: c.color,
        children: [],
      }) as BasicTypeCharts,
  )

  const handlePrint = () => {
    window.print()
  }

  const isXlsxExportDisabled = isExportDisabled(results.totalRespondents)

  const handleExportXlsx = async () => {
    const result = await exportSurveyResponsesToXlsx(results.surveyId, getSurveyCategoryColors())
    if (!result.success) {
      showErrorToast(result.errorMessage)
      return
    }

    downloadFile([result.data.xlsxContent], result.data.fileName, 'xlsx')
  }

  return (
    <div className={`${styles.page} pt2`}>
      <section className="mb1">
        <Typography variant="h4" className="mb-2">
          {t('title')}
        </Typography>
        <Typography variant="body1" color="text.secondary" className="mb0">
          {t('subtitle')}
        </Typography>
      </section>

      <StatsSection results={filtered} resultsUnit={StudyResultUnit.T} />

      {results.entities.length > 0 && (
        <EntityFilterSection
          entities={results.entities}
          selectedEntity={selectedEntity}
          onSelectEntity={setSelectedEntity}
        />
      )}

      <ChartsSection chartItems={chartItems} />

      <KeyStatsSection keyStats={filtered.keyStats} />

      <div className="flex gapped1 mt1">
        <Tooltip title={isXlsxExportDisabled ? t('export.disabledMinRespondents') : ''}>
          <span>
            <Button
              variant="outlined"
              startIcon={<DownloadIcon />}
              onClick={handleExportXlsx}
              disabled={isXlsxExportDisabled}
              data-testid="export-data-xlsx-button"
            >
              {t('export.dataXlsx')}
            </Button>
          </span>
        </Tooltip>
        <Button variant="outlined" startIcon={<Print />} onClick={handlePrint}>
          {t('export.print')}
        </Button>
      </div>
    </div>
  )
}

export default ResultsDashboard
