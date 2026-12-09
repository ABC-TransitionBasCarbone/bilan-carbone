'use client'
import { completeResetOrActivation, getTokenAction } from '@/services/serverFunctions/auth'
import ResetFormCommon from '@abc-transitionbascarbone/common/components/auth/ResetFormCommon'
import LoadingButton from '@abc-transitionbascarbone/common/components/base/LoadingButton'
import { useServerFunction } from '@abc-transitionbascarbone/common/components/hooks/useServerFunction'
import ResetLinkAlreadyUsed from '@abc-transitionbascarbone/common/components/pages/ResetLinkAlreadyUsed'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { signOutEnv } from '@abc-transitionbascarbone/common/services/auth/auth.utils'
import { getEnvRoute } from '@abc-transitionbascarbone/common/utils/environments'
import { UserSession } from 'next-auth'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

interface Props {
  user?: UserSession
  token: string
  environment?: Environment
}

const ResetForm = ({ user, token, environment = Environment.BC }: Props) => {
  const [tokenAction, setTokenAction] = useState<{
    token: string
    action: Awaited<ReturnType<typeof getTokenAction>>
  }>()

  useEffect(() => {
    let isCurrentToken = true

    getTokenAction(token).then((action) => {
      if (isCurrentToken) {
        setTokenAction({ token, action })
      }
    })

    return () => {
      isCurrentToken = false
    }
  }, [token])

  useEffect(() => {
    if (user) {
      signOutEnv(environment, { redirect: false })
    }
  }, [user])

  const router = useRouter()
  const t = useTranslations('login.form')
  const [submitting, setSubmitting] = useState(false)
  const { callServerFunction } = useServerFunction()

  const completeTokenAction = async (password?: string) => {
    await callServerFunction(() => completeResetOrActivation(password, token, environment), {
      getSuccessMessage: () => t('validated'),
      getErrorMessage: () => t('resetError'),
      onSuccess: () => {
        setSubmitting(false)
        router.push(getEnvRoute('login', environment))
      },
      onError: () => {
        setSubmitting(false)
      },
    })
  }

  if (!tokenAction || tokenAction.token !== token) {
    return null
  }

  if (tokenAction.action === 'invalid') {
    return <ResetLinkAlreadyUsed environment={environment} />
  }

  if (tokenAction.action === 'account-activation') {
    const activate = async () => {
      setSubmitting(true)
      await completeTokenAction()
    }

    return (
      <div className="mt1">
        <p>{t('studyInvitationActivation')}</p>
        <LoadingButton fullWidth loading={submitting} onClick={activate}>
          {t('activateStudyInvitation')}
        </LoadingButton>
      </div>
    )
  }

  return <ResetFormCommon resetPassword={completeTokenAction} submitting={submitting} setSubmitting={setSubmitting} />
}

export default ResetForm
