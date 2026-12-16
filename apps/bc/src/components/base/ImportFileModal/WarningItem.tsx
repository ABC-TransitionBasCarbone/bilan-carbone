import { ImportWarning } from '@/types/import.types'
import { formatEf } from '@/utils/import.utils'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import { ListItem, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import styles from './ImportFileModal.module.css'

interface Props {
  w: ImportWarning
  lineNumbers: number[]
  t: ReturnType<typeof useTranslations>
}

const WarningItem = ({ w, lineNumbers, t }: Props) => {
  const lines =
    lineNumbers.length > 0
      ? ` (${t('affectedLines', { count: lineNumbers.length, lines: lineNumbers.join(', ') })})`
      : ''
  let warningMessage: string | null = null
  if (w.type === 'validationSkipped') {
    warningMessage = t('warningValidationSkipped')
  }
  if (w.type === 'efMissing') {
    warningMessage = t('warningEfMissing', { sourceName: w.sourceName ?? '' })
  }
  if (w.type === 'efMissingUnit') {
    warningMessage = t('warningEfMissingUnit', { searched: w.searchedName ?? '' })
  }
  if (w.type === 'unitMissingPrefix') {
    warningMessage = t('warningUnitMissingPrefix', {
      foundUnit: w.foundUnit ?? '',
      resolvedValue: w.resolvedValue ?? '',
    })
  }
  if (w.type === 'tagNotFound') {
    warningMessage = t('warningTagNotFound', { tagName: w.searchedName ?? '' })
  }
  if (w.type === 'tagAmbiguous') {
    warningMessage = t('warningTagAmbiguous', { tagName: w.searchedName ?? '' })
  }
  if (w.type === 'siteReplaced' || w.type === 'tagReplaced') {
    warningMessage = t(w.type === 'siteReplaced' ? 'warningSiteReplaced' : 'warningTagReplaced', {
      searched: w.searchedName ?? '',
      found: w.foundTitle ?? '',
    })
  }
  if (warningMessage) {
    return (
      <ListItem disableGutters>
        <Typography variant="body2">
          {warningMessage}
          {lines}
        </Typography>
      </ListItem>
    )
  }

  const searched = formatEf(w.searchedName, w.searchedValue, w.searchedUnit)
  const found =
    w.foundTitle !== undefined || w.foundValue !== undefined ? formatEf(w.foundTitle, w.foundValue, w.foundUnit) : null

  return (
    <ListItem disableGutters>
      <div>
        <Typography variant="body2">
          {t('warningEfNotFound', { searched })}
          {lines}
        </Typography>
        {w.candidates ? (
          <>
            <Typography variant="body2" className="align-center gapped025">
              {t('warningEfAmbiguous')}
            </Typography>
            {w.candidates.map((c, j) => (
              <Typography key={j} variant="body2" className="align-center gapped025">
                {'  – '}
                {formatEf(c.foundTitle, c.foundValue, c.foundUnit)}
              </Typography>
            ))}
            <Typography variant="body2" fontWeight="bold" className="align-center gapped025">
              <ArrowForwardIcon className={styles.warningArrow} />
              {t('warningEfLeftEmpty')}
            </Typography>
          </>
        ) : (
          <Typography variant="body2" fontWeight="bold" className="align-center gapped025">
            <ArrowForwardIcon className={styles.warningArrow} />
            {found ? `${t('warningEfReplacedBy')} ${found}` : t('warningEfLeftEmpty')}
          </Typography>
        )}
      </div>
    </ListItem>
  )
}

export default WarningItem
