'use client'

import { useAppEnvironmentStore } from '@/store/AppEnvironment'
import Block from '@abc-transitionbascarbone/common/components/base/Block'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { getEnvVarClient } from '@abc-transitionbascarbone/common/utils/environmentClient'
import { useTranslations } from 'next-intl'

const Error = () => {
  const { environment } = useAppEnvironmentStore()
  const support = getEnvVarClient('SUPPORT_EMAIL', environment)

  const t = useTranslations('error')
  return (
    <Block title={t('error')} as="h1">
      {customRich(t, 'contactSupport', {
        p: (children) => <p>{children}</p>,
        homePageUrl: '/',
        supportUrl: `mailto:${support}`,
        supportEmail: support,
        logoutUrl: `/logout?env=${environment}`,
      })}
    </Block>
  )
}

export default Error
