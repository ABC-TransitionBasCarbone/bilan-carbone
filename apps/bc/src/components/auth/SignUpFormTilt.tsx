'use client'

import type { getAssociationByIdentifier } from '@/services/associationApi'
import { getAssociationEstablishments, signUpWithSiretOrCNC } from '@/services/serverFunctions/user'
import { SignUpTiltCommand, SignUpTiltCommandValidation } from '@/services/serverFunctions/user.command'
import Form from '@abc-transitionbascarbone/common/components/base/Form'
import LoadingButton from '@abc-transitionbascarbone/common/components/base/LoadingButton'
import { FormTextField } from '@abc-transitionbascarbone/common/components/form/TextField'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { getEnvVarClient } from '@abc-transitionbascarbone/common/utils/environmentClient'
import { getEnvRoute } from '@abc-transitionbascarbone/common/utils/environments'
import { zodResolver } from '@hookform/resolvers/zod'
import { FormControl, FormControlLabel, FormLabel, Radio, RadioGroup } from '@mui/material'
import classNames from 'classnames'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import authStyles from './Auth.module.css'

const SignUpFormTilt = () => {
  const contactMail = getEnvVarClient('SUPPORT_EMAIL', Environment.TILT)
  const t = useTranslations('signup')
  const tForm = useTranslations('login.form')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [success, setSuccess] = useState(false)
  const [lookup, setLookup] = useState<
    NonNullable<Awaited<ReturnType<typeof getAssociationByIdentifier>>>['establishments'] | null
  >(null)
  const [selectedSiret, setSelectedSiret] = useState('')

  const searchParams = useSearchParams()

  const { control, getValues, setValue, handleSubmit } = useForm<SignUpTiltCommand>({
    resolver: zodResolver(SignUpTiltCommandValidation),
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
    const identifier = getValues().siret.trim().toUpperCase()
    setMessage('')
    setSubmitting(true)

    if (!/^\d{14}$/.test(identifier) && !lookup) {
      const result = await getAssociationEstablishments(identifier)
      if (!result.success) {
        setSubmitting(false)
        setSuccess(false)
        setMessage(result.errorMessage)
        return
      }
      setLookup(result.data)
      setSelectedSiret('')
      if (result.data.length) {
        setSubmitting(false)
        return
      }
    } else if (lookup?.length && !selectedSiret) {
      setSubmitting(false)
      setSuccess(false)
      setMessage('Association establishment required')
      return
    }

    const activation = await signUpWithSiretOrCNC(
      getValues().email,
      identifier,
      Environment.TILT,
      lookup?.length ? selectedSiret : undefined,
    )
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
        <FormTextField
          control={control}
          name="email"
          className={authStyles.input}
          label={t('email')}
          placeholder={t('emailPlaceholder')}
          data-testid="activation-email"
        />
        <FormTextField
          control={control}
          name="siret"
          className={authStyles.input}
          label={t('siret')}
          placeholder={t('siretPlaceholder')}
          data-testid="activation-siret"
          onChangeCapture={() => {
            setLookup(null)
            setSelectedSiret('')
            setMessage('')
          }}
        />
        {!!lookup?.length && (
          <FormControl component="fieldset">
            <FormLabel id="establishment-label">{t('establishment')}</FormLabel>
            <RadioGroup
              aria-labelledby="establishment-label"
              value={selectedSiret}
              onChange={(event) => setSelectedSiret(event.target.value)}
            >
              {lookup.map((establishment) => (
                <FormControlLabel
                  key={establishment.siret}
                  value={establishment.siret}
                  control={<Radio />}
                  label={`${establishment.name} — ${establishment.siret} — ${establishment.address || t('addressUnavailable')}`}
                />
              ))}
            </RadioGroup>
          </FormControl>
        )}
        <LoadingButton data-testid="activation-button" type="submit" loading={submitting} variant="contained" fullWidth>
          {t('validate')}
        </LoadingButton>
        {message && (
          <p className={classNames(!success ? 'error' : '')} data-testid="activation-form-message">
            {customRich(
              t,
              message,
              {
                support: (children) => <Link href={`mailto:${contactMail}`}>{children}</Link>,
              },
              Environment.TILT,
            )}
          </p>
        )}
        <div className={authStyles.bottomLink}>
          {tForm('alreadyRegistered')}
          <Link className="ml-2" href={getEnvRoute('login', Environment.TILT)} prefetch={false}>
            {tForm('login')}
          </Link>
        </div>
      </FormControl>
    </Form>
  )
}

export default SignUpFormTilt
