'use client'

import { hasAccountActivation } from '@/services/permissions/environment'
import LoginFormCommon from '@abc-transitionbascarbone/common/components/auth/LoginFormCommon'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { getEnvVarClient } from '@abc-transitionbascarbone/common/utils/environmentClient'
import { getEnvRoute } from '@abc-transitionbascarbone/common/utils/environments'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

interface Props {
  environment?: Environment
}

const LoginForm = ({ environment = Environment.BC }: Props) => {
  'use memo'

  const support = getEnvVarClient('SUPPORT_EMAIL', environment)
  const t = useTranslations('login.form')
  const tMfa = useTranslations('mfa')

  const getResetLink = (email: string) => getEnvRoute(`reset-password?email=${email}`, environment)
  const getActivationLink = (email: string) =>
    getEnvRoute(
      hasAccountActivation(environment) ? `activation?email=${email}` : `register?email=${email}`,
      environment,
    )

  return (
    <LoginFormCommon
      errorMessageCustom={(error) =>
        customRich(t, error, {
          link: (children) => <Link href={`mailto:${support}`}>{children}</Link>,
        })
      }
      getResetLink={getResetLink}
      getActivationLink={getActivationLink}
      t={t}
      tMfa={tMfa}
    />
  )
}

export default LoginForm
