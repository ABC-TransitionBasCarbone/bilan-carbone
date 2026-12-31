import { recoverCorrectionWithOptionalArchive } from '@/services/correctionRecovery'
import Modal from '@abc-transitionbascarbone/common/components/modals/Modal'
import { useToast } from '@abc-transitionbascarbone/common/ui'
import { Alert } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import styles from './StudyCorrectionActions.module.css'

interface Props {
  studyId: string
  label: string
  open: boolean
  canArchive: boolean
  onClose: () => void
}

const RecoverCorrectionModal = ({ studyId, label, open, canArchive, onClose }: Props) => {
  const t = useTranslations('study.recoverCorrection')
  const tCommon = useTranslations('common')
  const tSpinner = useTranslations('spinner')
  const router = useRouter()
  const { showErrorToast, showSuccessToast } = useToast()
  const [loading, startTransition] = useTransition()
  const [error, setError] = useState(false)

  const close = () => {
    setError(false)
    onClose()
  }

  const recover = (archiveCurrent: boolean) => {
    setError(false)
    startTransition(async () => {
      try {
        const result = await recoverCorrectionWithOptionalArchive(studyId, archiveCurrent)
        if (!result.success) {
          setError(true)
          return
        }
        close()
        if (result.archiveFailed) {
          showErrorToast(t('archiveError'))
        } else {
          showSuccessToast(t('success'))
        }
        router.push(`/etudes/${result.data.id}`)
        router.refresh()
      } catch (error) {
        console.error('Could not recover correction', error)
        setError(true)
      }
    })
  }

  return (
    <Modal
      label={label}
      title={t('title')}
      open={open}
      onClose={close}
      closeLabel={tCommon('action.close')}
      closeDisabled={loading}
      className={styles.modal}
      actions={[
        {
          children: tCommon('action.cancel'),
          variant: 'outlined',
          onClick: close,
          disabled: loading,
        },
        {
          children: t('withoutArchiving'),
          variant: 'outlined',
          disabled: loading,
          onClick: () => recover(false),
        },
        {
          children: t('withArchiving'),
          variant: 'contained',
          disabled: loading || !canArchive,
          onClick: () => recover(true),
        },
      ]}
    >
      <div className="flex-col gapped1">
        <p>{t('description')}</p>
        <Alert severity="info">{t('sharingWarning')}</Alert>
        {loading && <p role="status">{tSpinner('loading')}</p>}
        {error && <Alert severity="error">{tCommon('error')}</Alert>}
      </div>
    </Modal>
  )
}

export default RecoverCorrectionModal
