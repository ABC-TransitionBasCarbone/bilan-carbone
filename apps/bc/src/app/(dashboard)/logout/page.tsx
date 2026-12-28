'use client'

import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { signOutEnv } from '@abc-transitionbascarbone/common/services/auth/auth.utils'
import { useSearchParams } from 'next/navigation'
import { useEffect } from 'react'

const LogoutPage = () => {
  const searchParams = useSearchParams()

  useEffect(() => {
    signOutEnv((searchParams.get('env') as Environment) || undefined)
  }, [])

  return <div />
}

export default LogoutPage
