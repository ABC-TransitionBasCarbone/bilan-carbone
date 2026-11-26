import { GroupedImportMessage, ImportError } from '@/types/import.types'
import { Alert, AlertTitle, List, ListItem, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import styles from './ImportFileModal.module.css'

interface Props {
  errors: GroupedImportMessage<ImportError>[]
  t: ReturnType<typeof useTranslations>
}

const ErrorList = ({ errors, t }: Props) => (
  <div className={styles.errorAlert}>
    <Alert severity="error">
      <AlertTitle>{t('errorTitle')}</AlertTitle>
      <List dense className={styles.errorList}>
        {errors.map(({ item, lineNumbers }, i) => (
          <ListItem key={i} disableGutters className="py025">
            <Typography variant="body2">
              {t(item.key, item.value !== undefined ? { value: item.value } : undefined)}
              {lineNumbers.length > 0 &&
                ` (${t('affectedLines', { count: lineNumbers.length, lines: lineNumbers.join(', ') })})`}
            </Typography>
          </ListItem>
        ))}
      </List>
    </Alert>
  </div>
)

export default ErrorList
