'use client'

import { delayMfaPrompt, dismissMfaPrompt } from '@/services/serverFunctions/mfa'
import { useServerFunction } from '@abc-transitionbascarbone/common/components/hooks/useServerFunction'
import Modal from '@abc-transitionbascarbone/common/components/modals/Modal'
import { useToast } from '@abc-transitionbascarbone/common/ui'
import { useTranslations } from 'next-intl'
import { ReactNode, useState } from 'react'

interface Props {
  onClose?: () => void
  children?: ReactNode
}

const MfaPrompt = ({ onClose, children }: Props) => {
  const t = useTranslations('mfa')
  const tError = useTranslations('error')
  const { callServerFunction } = useServerFunction()
  const { showErrorToast } = useToast()
  const [open, setOpen] = useState(true)
  const [saving, setSaving] = useState(false)

  const close = () => {
    setOpen(false)
    onClose?.()
  }

  const saveChoice = async (remind: boolean) => {
    setSaving(true)
    try {
      await callServerFunction(() => (remind ? delayMfaPrompt() : dismissMfaPrompt()), { onSuccess: close })
    } catch (error) {
      console.error('MfaPrompt: failed to save reminder', error)
      showErrorToast(tError('default'))
    } finally {
      setSaving(false)
    }
  }

  if (!open) {
    return children
  }

  const dismiss = () => {
    void saveChoice(false)
  }

  return (
    <Modal
      label="mfa"
      open={open}
      onClose={dismiss}
      closeLabel={t('close')}
      closeDisabled={saving}
      title={t('title')}
      actions={[
        { actionType: 'button', children: t('later'), onClick: dismiss, disabled: saving },
        {
          actionType: 'loadingButton',
          children: t('remind'),
          onClick: () => saveChoice(true),
          loading: saving,
          'data-testid': 'mfa-remind',
        },
        { actionType: 'button', children: t('activate'), disabled: true },
      ]}
    >
      <p>{t('description')}</p>
      <p>{t('availability')}</p>
    </Modal>
  )
}

export default MfaPrompt
