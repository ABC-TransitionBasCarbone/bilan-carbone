'use client'

import { clearMessageBannerDismissals } from '@abc-transitionbascarbone/common/utils/messageBanner'
import { zodResolver } from '@hookform/resolvers/zod'
import Visibility from '@mui/icons-material/Visibility'
import VisibilityOff from '@mui/icons-material/VisibilityOff'
import { FormControl, IconButton, InputAdornment, TextField } from '@mui/material'
import classNames from 'classnames'
import { signIn } from 'next-auth/react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ReactNode, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { FormTextField } from '../form/TextField'
import Form from '../ui/base/Form'
import LoadingButton from '../ui/base/LoadingButton'
import authStyles from './Auth.module.css'
import styles from './LoginFormCommon.module.css'
import { LoginCommand, LoginCommandValidation } from './user.command'

interface Props {
  errorMessageCustom: (error: string) => ReactNode
  getResetLink: (email: string) => string
  getActivationLink: (email: string) => string
  t: (key: string) => string
  tMfa?: (key: 'loginCode' | 'MFA_ERROR') => string
}

const LoginFormCommon = ({ errorMessageCustom, getResetLink, getActivationLink, t, tMfa }: Props) => {
  'use memo'

  const router = useRouter()
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<'' | 'error' | 'MFA_ERROR'>('')
  const [mfaChallenge, setMfaChallenge] = useState<{ email: string; code: string } | null>(null)

  const { getValues, control, handleSubmit } = useForm<LoginCommand>({
    resolver: zodResolver(LoginCommandValidation),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: { email: '', password: '' },
  })

  const email = useWatch({ control, name: 'email', defaultValue: '' })

  if (mfaChallenge && mfaChallenge.email !== email) {
    setMfaChallenge(null)
    if (errorMessage === 'MFA_ERROR') {
      setErrorMessage('')
    }
  }

  const onSubmit = async () => {
    setErrorMessage('')
    setSubmitting(true)

    const values = getValues()
    let result
    try {
      result = await signIn('credentials', {
        ...values,
        email: values.email.toLowerCase(),
        ...(tMfa && mfaChallenge?.email === values.email ? { totp: mfaChallenge.code } : {}),
        redirect: false,
      })
    } catch (error) {
      console.error('LoginForm: sign-in failed', error)
      setSubmitting(false)
      setErrorMessage('error')
      return
    }

    if (!result || result.error) {
      setSubmitting(false)
      if (tMfa && result?.error === 'MFA_REQUIRED') {
        setMfaChallenge({ email: values.email, code: '' })
      } else if (tMfa && result?.error === 'MFA_ERROR') {
        setMfaChallenge({ email: values.email, code: '' })
        setErrorMessage(result.error)
      } else {
        setErrorMessage('error')
      }
    } else {
      clearMessageBannerDismissals()
      router.push('/?fromLogin')
    }
  }

  return (
    <Form onSubmit={handleSubmit(onSubmit)} className="grow justify-center">
      <FormControl className={authStyles.form}>
        <FormTextField
          className="grow"
          control={control}
          name="email"
          label={t('email')}
          placeholder={t('emailPlaceholder')}
          data-testid="input-email"
          trim
        />
        <FormTextField
          className={classNames(authStyles.input, 'grow')}
          control={control}
          name="password"
          label={t('password')}
          placeholder={t('passwordPlaceholder')}
          endAdornment={
            <InputAdornment position="end">
              <IconButton
                aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                onClick={() => setShowPassword((show) => !show)}
              >
                {showPassword ? <VisibilityOff /> : <Visibility />}
              </IconButton>
            </InputAdornment>
          }
          iconPosition="after"
          data-testid="input-password"
          type={showPassword ? 'text' : 'password'}
          error={errorMessage === 'error'}
        />
        {tMfa && mfaChallenge?.email === email && (
          <TextField
            label={tMfa('loginCode')}
            value={mfaChallenge.code}
            onChange={(event) =>
              setMfaChallenge({ ...mfaChallenge, code: event.target.value.replace(/\D/g, '').slice(0, 6) })
            }
            autoComplete="one-time-code"
            slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '[0-9]{6}', maxLength: 6 } }}
            required
            fullWidth
          />
        )}
        <Link data-testid="reset-password-link" className={styles.link} href={getResetLink(email)} prefetch={false}>
          {t('forgotPassword')}
        </Link>
        <LoadingButton data-testid="login-button" type="submit" loading={submitting} fullWidth>
          {t('login')}
        </LoadingButton>
        {errorMessage && (
          <p className="error" role="alert">
            {tMfa && errorMessage !== 'error' ? tMfa(errorMessage) : errorMessageCustom(errorMessage)}
          </p>
        )}
        <div className={authStyles.bottomLink}>
          {t('firstConnection')}
          <Link data-testid="activation-button" className="ml-2" href={getActivationLink(email)} prefetch={false}>
            {t('activate')}
          </Link>
        </div>
      </FormControl>
    </Form>
  )
}

export default LoginFormCommon
