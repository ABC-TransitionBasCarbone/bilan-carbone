import MfaPrompt from '@/components/mfa/MfaPrompt'
import { updateUserProfile } from '@/services/serverFunctions/user'
import { EditProfileCommand, EditProfileCommandValidation } from '@/services/serverFunctions/user.command'
import Form from '@abc-transitionbascarbone/common/components/base/Form'
import LoadingButton from '@abc-transitionbascarbone/common/components/base/LoadingButton'
import { useServerFunction } from '@abc-transitionbascarbone/common/components/hooks/useServerFunction'
import { Button } from '@abc-transitionbascarbone/common/ui'
import { zodResolver } from '@hookform/resolvers/zod'
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline'
import CloseIcon from '@mui/icons-material/Close'
import DoneIcon from '@mui/icons-material/Done'
import EditIcon from '@mui/icons-material/Edit'
import HelpOutlineIcon from '@mui/icons-material/HelpOutline'
import PersonOutlineIcon from '@mui/icons-material/PersonOutline'
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined'
import { TextField } from '@mui/material'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import LocaleSelector from './LocaleSelector'
import styles from './Profile.module.css'
import ProfileCard from './ProfileCard'

interface Props {
  version: string
  mfaEnabled: boolean
  mfaActive: boolean
}

const Profile = ({ version, mfaEnabled, mfaActive }: Props) => {
  const { data: session, update: updateSession } = useSession()
  const router = useRouter()

  const t = useTranslations('profile')
  const tMfa = useTranslations('mfa')
  const [editing, setEditing] = useState(false)
  const [mfaOpen, setMfaOpen] = useState(false)
  const [nameClick, setNameClick] = useState(0)
  const { callServerFunction } = useServerFunction()

  const form = useForm<EditProfileCommand>({
    resolver: zodResolver(EditProfileCommandValidation),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: {
      firstName: session?.user.firstName,
      lastName: session?.user.lastName,
    },
  })

  useEffect(() => {
    form.reset({ firstName: session?.user.firstName, lastName: session?.user.lastName })
  }, [form, session])

  if (!session) {
    return null
  }

  const onSubmit = async () => {
    form.clearErrors()
    await callServerFunction(() => updateUserProfile(form.getValues()), {
      onSuccess: async () => {
        setEditing(false)
        await updateSession()
      },
    })
  }

  const onCancel = () => {
    setEditing(false)
    form.reset()
  }
  return (
    <div className={styles.profile}>
      <ProfileCard
        title={t('personalInformation')}
        icon={<PersonOutlineIcon />}
        action={
          editing ? (
            <div className={styles.formActions}>
              <Button
                data-testid="cancel-update-profile"
                onClick={onCancel}
                aria-label={t('cancelUpdate')}
                title={t('cancelUpdate')}
                variant="outlined"
              >
                <CloseIcon />
              </Button>
              <LoadingButton
                type="submit"
                form="edit-profile-form"
                loading={form.formState.isSubmitting}
                data-testid="update-profile"
                aria-label={t(form.formState.isSubmitting ? 'updating' : 'update')}
                title={t(form.formState.isSubmitting ? 'updating' : 'update')}
                iconButton
              >
                <DoneIcon />
              </LoadingButton>
            </div>
          ) : (
            <Button
              data-testid="edit-profile"
              onClick={() => setEditing(true)}
              aria-label={`${t('edit')} : ${t('personalInformation')}`}
              variant="outlined"
              startIcon={<EditIcon />}
            >
              {t('edit')}
            </Button>
          )
        }
      >
        {editing ? (
          <Form id="edit-profile-form" onSubmit={form.handleSubmit(onSubmit)}>
            <div className={styles.editForm}>
              <Controller
                control={form.control}
                name="firstName"
                render={({ field: { ref, ...field }, fieldState }) => (
                  <TextField
                    {...field}
                    inputRef={ref}
                    value={field.value ?? ''}
                    data-testid="edit-user-firstName"
                    label={t('firstName')}
                    size="small"
                    fullWidth
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                )}
              />
              <Controller
                control={form.control}
                name="lastName"
                render={({ field: { ref, ...field }, fieldState }) => (
                  <TextField
                    {...field}
                    inputRef={ref}
                    value={field.value ?? ''}
                    data-testid="edit-user-lastName"
                    label={t('lastName')}
                    size="small"
                    fullWidth
                    error={!!fieldState.error}
                    helperText={fieldState.error?.message}
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                )}
              />
              <div>
                <p className={styles.label}>{t('email')}</p>
                <p className={styles.value}>{session.user.email}</p>
              </div>
            </div>
          </Form>
        ) : (
          <div className={styles.details}>
            <div>
              <p className={styles.label}>{t('fullName')}</p>
              <p className={styles.value} onClick={() => setNameClick(nameClick + 1)}>
                {session.user.firstName} {session.user.lastName}
              </p>
            </div>
            <div>
              <p className={styles.label}>{t('email')}</p>
              <p className={styles.value}>{session.user.email}</p>
            </div>
          </div>
        )}
      </ProfileCard>

      <LocaleSelector />

      {mfaEnabled && (
        <ProfileCard
          title={t('security')}
          icon={<ShieldOutlinedIcon />}
          action={
            mfaActive ? (
              <span className={styles.mfaActive}>
                <CheckCircleOutlineIcon aria-hidden="true" />
                {tMfa('activeOnAccount')}
              </span>
            ) : (
              <Button
                data-testid="open-mfa-prompt"
                onClick={() => setMfaOpen(true)}
                variant="outlined"
                startIcon={<HelpOutlineIcon />}
              >
                {t('learnMore')}
              </Button>
            )
          }
        >
          <div>
            <h3 className={styles.subtitle}>{tMfa('title')}</h3>
            <p className={styles.description}>{t('securityDescription')}</p>
          </div>
          {mfaOpen && <MfaPrompt onClose={() => setMfaOpen(false)} onActivated={() => router.refresh()} />}
        </ProfileCard>
      )}
      <Link data-testid="legal-notices-link" href="/mentions-legales" className={styles.legalLink}>
        {t('legalNotices')}
      </Link>
      {nameClick > 4 && <span>{t('version') + version}</span>}
    </div>
  )
}

export default Profile
