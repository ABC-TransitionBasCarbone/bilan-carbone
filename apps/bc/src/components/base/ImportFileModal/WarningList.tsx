import { GroupedImportMessage, ImportWarning } from '@/types/import.types'
import { Alert, AlertTitle, List } from '@mui/material'
import { useTranslations } from 'next-intl'
import styles from './ImportFileModal.module.css'
import WarningItem from './WarningItem'

interface Props {
  warnings: GroupedImportMessage<ImportWarning>[]
  t: ReturnType<typeof useTranslations>
}

const WarningList = ({ warnings, t }: Props) => (
  <div className={styles.errorAlert}>
    <Alert severity="warning">
      <AlertTitle>{t('warningTitle')}</AlertTitle>
      <List dense className={styles.errorList}>
        {warnings.map(({ item, lineNumbers }, i) => (
          <WarningItem key={i} w={item} lineNumbers={lineNumbers} t={t} />
        ))}
      </List>
    </Alert>
  </div>
)

export default WarningList
