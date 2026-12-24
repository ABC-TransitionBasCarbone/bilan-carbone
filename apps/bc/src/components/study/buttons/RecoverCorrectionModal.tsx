import Modal from '@abc-transitionbascarbone/common/components/modals/Modal'
import { Alert } from '@mui/material'
import { useTranslations } from 'next-intl'
import styles from './StudyCorrectionActions.module.css'

interface Props {
  label: string
  open: boolean
  onClose: () => void
}

const RecoverCorrectionModal = ({ label, open, onClose }: Props) => {
  const t = useTranslations('study.recoverCorrection')
  const tCommon = useTranslations('common')

  return (
    <Modal
      label={label}
      title={t('title')}
      open={open}
      onClose={onClose}
      closeLabel={tCommon('action.close')}
      className={styles.modal}
      actions={[
        {
          children: tCommon('action.cancel'),
          variant: 'outlined',
          onClick: onClose,
        },
        {
          children: t('withoutArchiving'),
          variant: 'outlined',
          disabled: true,
        },
        {
          children: t('withArchiving'),
          variant: 'contained',
          disabled: true,
        },
      ]}
    >
      <div className="flex-col gapped1">
        <p>{t('description')}</p>
        <Alert severity="info">{t('unavailable')}</Alert>
      </div>
    </Modal>
  )
}

export default RecoverCorrectionModal
