'use client'
import StudyInvitationActivationForm from '@/components/auth/StudyInvitationActivationForm'
import { checkStudyInvitationActivationToken, checkToken, reset } from '@/services/serverFunctions/auth'
import ResetFormCommon from '@abc-transitionbascarbone/common/components/auth/ResetFormCommon'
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
  const [tokenStatus, setTokenStatus] = useState<{
    token: string
    invalidResetLink: boolean
    studyInvitationActivation: boolean
  }>()

  useEffect(() => {
    let isCurrentToken = true

    Promise.all([checkToken(token), checkStudyInvitationActivationToken(token)]).then(
      ([invalidToken, isStudyInvitationActivation]) => {
        if (isCurrentToken) {
          setTokenStatus({
            token,
            invalidResetLink: invalidToken,
            studyInvitationActivation: isStudyInvitationActivation,
          })
        }
      },
    )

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

  if (!tokenStatus || tokenStatus.token !== token) {
    return null
  }

  if (tokenStatus.invalidResetLink) {
    return <ResetLinkAlreadyUsed environment={environment} />
  }

  if (tokenStatus.studyInvitationActivation) {
    return <StudyInvitationActivationForm token={token} environment={environment} />
  }

  const loginLink = getEnvRoute('login', environment)

  const resetPassword = async (password: string) => {
    await callServerFunction(() => reset(password, token, environment), {
      getSuccessMessage: () => t('validated'),
      getErrorMessage: () => t('resetError'),
      onSuccess: () => {
        setSubmitting(false)
        router.push(loginLink)
      },
      onError: () => {
        setSubmitting(false)
      },
    })
  }

  return <ResetFormCommon resetPassword={resetPassword} submitting={submitting} setSubmitting={setSubmitting} />
}

export default ResetForm
