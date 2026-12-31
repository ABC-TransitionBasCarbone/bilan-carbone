'use client'

import { confirmMfaSetup, delayMfaPrompt, dismissMfaPrompt, startMfaSetup } from '@/services/serverFunctions/mfa'
import { useServerFunction } from '@abc-transitionbascarbone/common/components/hooks/useServerFunction'
import Modal from '@abc-transitionbascarbone/common/components/modals/Modal'
import { useToast } from '@abc-transitionbascarbone/common/ui'
import { TextField } from '@mui/material'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import { ReactNode, useState } from 'react'
import styles from './MfaPrompt.module.css'

const setupErrors: Record<string, string> = {
  'Invalid MFA code': 'invalidCode',
  'Too many MFA setup attempts': 'tooManyAttempts',
  'MFA setup is missing or expired': 'expired',
  'MFA setup is missing, expired or changed': 'expired',
  'MFA is already enabled': 'alreadyEnabled',
}

interface Props {
  onClose?: () => void
  onActivated?: () => void
  children?: ReactNode
}

const MfaPrompt = ({ onClose, onActivated, children }: Props) => {
  const t = useTranslations('mfa')
  const tError = useTranslations('error')
  const { callServerFunction } = useServerFunction()
  const { showErrorToast } = useToast()
  const [open, setOpen] = useState(true)
  const [saving, setSaving] = useState(false)
  const [qrCode, setQrCode] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [activated, setActivated] = useState(false)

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

  const startSetup = async () => {
    setSaving(true)
    try {
      await callServerFunction(startMfaSetup, {
        onSuccess: ({ qrCodeDataUrl }) => {
          setQrCode(qrCodeDataUrl)
          setCode('')
        },
        getErrorMessage: (message) => t(setupErrors[message] ?? 'setupError'),
      })
    } catch (error) {
      console.error('MfaPrompt: failed to start setup', error)
      showErrorToast(tError('default'))
    } finally {
      setSaving(false)
    }
  }

  const confirmSetup = async () => {
    setSaving(true)
    try {
      await callServerFunction(() => confirmMfaSetup(code), {
        onSuccess: () => {
          setQrCode(null)
          setCode('')
          setActivated(true)
          onActivated?.()
        },
        getErrorMessage: (message) => t(setupErrors[message] ?? 'setupError'),
      })
    } catch (error) {
      console.error('MfaPrompt: failed to confirm setup', error)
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
      onClose={qrCode || activated ? close : dismiss}
      closeLabel={t('close')}
      closeDisabled={saving}
      title={t('title')}
      actions={
        activated
          ? [{ actionType: 'button', children: t('close'), onClick: close }]
          : qrCode
            ? [
                { actionType: 'button', children: t('restart'), onClick: startSetup, disabled: saving },
                {
                  actionType: 'loadingButton',
                  children: t('confirm'),
                  onClick: confirmSetup,
                  loading: saving,
                  disabled: !/^\d{6}$/.test(code),
                  'data-testid': 'mfa-confirm',
                },
              ]
            : [
                { actionType: 'button', children: t('later'), onClick: dismiss, disabled: saving },
                {
                  actionType: 'loadingButton',
                  children: t('remind'),
                  onClick: () => saveChoice(true),
                  loading: saving,
                  'data-testid': 'mfa-remind',
                },
                { actionType: 'loadingButton', children: t('activate'), onClick: startSetup, loading: saving },
              ]
      }
    >
      {activated ? (
        <p role="status">{t('activated')}</p>
      ) : qrCode ? (
        <form
          id="mfa-confirmation"
          className="flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            if (!saving && /^\d{6}$/.test(code)) {
              void confirmSetup()
            }
          }}
        >
          <p>{t('scan')}</p>
          <Image src={qrCode} alt={t('qrAlt')} width={240} height={240} unoptimized className={styles.qrCode} />
          <TextField
            label={t('code')}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            disabled={saving}
            autoComplete="one-time-code"
            slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '[0-9]{6}', maxLength: 6 } }}
            required
            fullWidth
          />
        </form>
      ) : (
        <p>{t('description')}</p>
      )}
    </Modal>
  )
}

export default MfaPrompt
