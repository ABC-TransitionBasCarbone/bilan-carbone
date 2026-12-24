'use client'

import { activateEmail } from '@/services/serverFunctions/user'
import { EmailCommand, EmailCommandValidation } from '@abc-transitionbascarbone/common/components/auth/user.command'
import Form from '@abc-transitionbascarbone/common/components/base/Form'
import LoadingButton from '@abc-transitionbascarbone/common/components/base/LoadingButton'
import { FormTextField } from '@abc-transitionbascarbone/common/components/form/TextField'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { getEnvVarClient } from '@abc-transitionbascarbone/common/utils/environmentClient'
import { zodResolver } from '@hookform/resolvers/zod'
import { FormControl } from '@mui/material'
import classNames from 'classnames'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import authStyles from './Auth.module.css'

interface Props {
  environment?: Environment
}

const ActivationForm = ({ environment = Environment.BC }: Props) => {
  const contactMail = getEnvVarClient('SUPPORT_EMAIL', environment)
  const t = useTranslations('activation')
  const tLinks = useTranslations('links')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [success, setSuccess] = useState(false)

  const searchParams = useSearchParams()

  const { control, getValues, setValue, handleSubmit } = useForm<EmailCommand>({
    resolver: zodResolver(EmailCommandValidation),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: {
      email: searchParams.get('email') ?? '',
    },
  })

  useEffect(() => {
    const email = searchParams.get('email')
    if (email) {
      setValue('email', email)
    }
  }, [searchParams, setValue])

  const onSubmit = async () => {
    setMessage('')
    setSubmitting(true)

    const activation = await activateEmail(getValues().email, environment)

    setSubmitting(false)

    if (activation.success) {
      setSuccess(true)
      setMessage(activation.data)
    } else {
      setSuccess(false)
      setMessage(activation.errorMessage)
    }
  }

  return (
    <Form onSubmit={handleSubmit(onSubmit)} className="grow justify-center">
      <FormControl className={authStyles.form}>
        <p>{t('description')}</p>
        <FormTextField
          control={control}
          name="email"
          className={authStyles.input}
          label={t('email')}
          placeholder={t('emailPlaceholder')}
          data-testid="activation-email"
          trim
        />
        <LoadingButton data-testid="activation-button" type="submit" loading={submitting} fullWidth>
          {t('validate')}
        </LoadingButton>
        {message && (
          <p className={classNames(!success ? 'error' : '')} data-testid="activation-form-message">
            {customRich(t, message, {
              env: environment,
              linkTranslations: tLinks,
              params: {
                support: (children) => <Link href={`mailto:${contactMail}`}>{children}</Link>,
              },
            })}
          </p>
        )}
      </FormControl>
    </Form>
  )
}

export default ActivationForm
