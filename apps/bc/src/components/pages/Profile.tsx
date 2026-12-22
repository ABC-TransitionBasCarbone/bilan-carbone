'use client'

import { SessionProvider } from 'next-auth/react'
import Profile from '../profile/Profile'

interface Props {
  version: string
  mfaEnabled: boolean
}

const ProfilePage = ({ version, mfaEnabled }: Props) => {
  return (
    <SessionProvider>
      <Profile version={version} mfaEnabled={mfaEnabled} />
    </SessionProvider>
  )
}

export default ProfilePage
