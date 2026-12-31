'use client'

import { switchLocale } from '@/i18n/locale'
import { getLocalesForEnv } from '@/services/permissions/environment'
import { useAppEnvironmentStore } from '@/store/AppEnvironment'
import { Button, useToast } from '@abc-transitionbascarbone/common/ui'
import CloseIcon from '@mui/icons-material/Close'
import EditIcon from '@mui/icons-material/Edit'
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined'
import { MenuItem, Select } from '@mui/material'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import styles from './Profile.module.css'
import ProfileCard from './ProfileCard'

const LocaleSelector = () => {
  const t = useTranslations('locale')
  const tProfile = useTranslations('profile')
  const tError = useTranslations('error')
  const locale = useLocale()
  const { showErrorToast } = useToast()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const { environment } = useAppEnvironmentStore()

  const availableLocales = environment ? getLocalesForEnv(environment) : []

  const changeLocale = async (value: string) => {
    const newLocale = availableLocales.find((availableLocale) => availableLocale === value)
    if (!newLocale) {
      console.error('LocaleSelector: unsupported locale', { value })
      showErrorToast(tError('default'))
      return
    }

    setSaving(true)
    try {
      await switchLocale(newLocale)
      setEditing(false)
    } catch (error) {
      console.error('LocaleSelector: failed to change locale', error)
      showErrorToast(tError('default'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ProfileCard
      title={t('selector')}
      icon={<LanguageOutlinedIcon />}
      action={
        <Button
          data-testid="edit-language"
          onClick={() => setEditing(!editing)}
          aria-label={`${tProfile(editing ? 'cancelUpdate' : 'edit')} : ${t('selector')}`}
          disabled={saving || !environment}
          variant="outlined"
          startIcon={editing ? <CloseIcon /> : <EditIcon />}
        >
          {tProfile(editing ? 'cancelUpdate' : 'edit')}
        </Button>
      }
    >
      {editing ? (
        <Select
          value={locale}
          inputProps={{ 'aria-label': t('selector') }}
          disabled={saving}
          onChange={(event) => changeLocale(event.target.value)}
        >
          {availableLocales.map((availableLocale) => (
            <MenuItem key={availableLocale} value={availableLocale}>
              {t(availableLocale)}
            </MenuItem>
          ))}
        </Select>
      ) : (
        <p className={styles.value}>{t(locale)}</p>
      )}
    </ProfileCard>
  )
}

export default LocaleSelector
