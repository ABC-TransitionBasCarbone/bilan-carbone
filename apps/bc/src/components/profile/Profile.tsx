import MfaPrompt from '@/components/mfa/MfaPrompt'
import { updateUserProfile } from '@/services/serverFunctions/user'
import { EditProfileCommand, EditProfileCommandValidation } from '@/services/serverFunctions/user.command'
import Form from '@abc-transitionbascarbone/common/components/base/Form'
import LoadingButton from '@abc-transitionbascarbone/common/components/base/LoadingButton'
import { FormTextField } from '@abc-transitionbascarbone/common/components/form/TextField'
import { useServerFunction } from '@abc-transitionbascarbone/common/components/hooks/useServerFunction'
import { Button } from '@abc-transitionbascarbone/common/ui'
import { zodResolver } from '@hookform/resolvers/zod'
import CloseIcon from '@mui/icons-material/Close'
import DoneIcon from '@mui/icons-material/Done'
import EditIcon from '@mui/icons-material/Edit'
import classNames from 'classnames'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import LocaleSelector from './LocaleSelector'
import styles from './Profile.module.css'

interface Props {
  version: string
  mfaEnabled: boolean
}

const Profile = ({ version, mfaEnabled }: Props) => {
  const { data: session, update: updateSession } = useSession()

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
    <div className={classNames(styles.gapped, 'grow justify-between')}>
      <div className="grow">
        <div className="mb1">
          {editing ? (
            <Form onSubmit={form.handleSubmit(onSubmit)}>
              <div className={classNames(styles.gapped, 'flex')}>
                <FormTextField
                  data-testid="edit-user-firstName"
                  control={form.control}
                  name="firstName"
                  label={t('firstName')}
                />
                <FormTextField
                  data-testid="edit-user-lastName"
                  control={form.control}
                  name="lastName"
                  label={t('lastName')}
                />
                <Button
                  className={styles.nameButton}
                  data-testid="cancel-update-profile"
                  onClick={onCancel}
                  aria-label={t('cancelUpdate')}
                  title={t('cancelUpdate')}
                >
                  <CloseIcon />
                </Button>
                <LoadingButton
                  type="submit"
                  className={styles.nameButton}
                  loading={form.formState.isSubmitting}
                  data-testid="update-profile"
                  aria-label={t(form.formState.isSubmitting ? 'updating' : 'update')}
                  title={t(form.formState.isSubmitting ? 'updating' : 'update')}
                  iconButton
                >
                  <DoneIcon />
                </LoadingButton>
              </div>
            </Form>
          ) : (
            <div className="align-center">
              <div className="mr1" onClick={() => setNameClick(nameClick + 1)}>
                {session.user.firstName} {session.user.lastName}
              </div>
              <Button data-testid="edit-profile" onClick={() => setEditing(true)}>
                <EditIcon />
              </Button>
            </div>
          )}
        </div>
        <div className="mb1">{session.user.email}</div>
        <LocaleSelector />
        {mfaEnabled && (
          <div className="mb1">
            <Button data-testid="open-mfa-prompt" onClick={() => setMfaOpen(true)}>
              {tMfa('profileButton')}
            </Button>
            {mfaOpen && <MfaPrompt onClose={() => setMfaOpen(false)} />}
          </div>
        )}
        <div className="mb1">
          <Link data-testid="legal-notices-link" href="/mentions-legales">
            {t('legalNotices')}
          </Link>
        </div>
        {nameClick > 4 && <span className="mb1">{t('version') + version}</span>}
      </div>
    </div>
  )
}

export default Profile
