'use client'

import { SessionProvider } from 'next-auth/react'
import Profile from '../profile/Profile'

interface Props {
  version: string
  mfaEnabled: boolean
  mfaActive: boolean
}

const ProfilePage = ({ version, mfaEnabled, mfaActive }: Props) => {
  return (
    <SessionProvider>
      <Profile version={version} mfaEnabled={mfaEnabled} mfaActive={mfaActive} />
    </SessionProvider>
  )
}

export default ProfilePage
