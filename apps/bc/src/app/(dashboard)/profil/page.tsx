import withAuth from '@/components/hoc/withAuth'
import ProfilePage from '@/components/pages/Profile'
import { isMfaEnabled } from '@/services/permissions/mfa'
import { getMfaStatus } from '@/services/serverFunctions/mfa'
import Block from '@abc-transitionbascarbone/common/components/base/Block'
import { getTranslations } from 'next-intl/server'
import pakage from '../../../../package.json'

const Profile = async () => {
  const mfaEnabled = isMfaEnabled()
  const [t, mfaStatus] = await Promise.all([
    getTranslations('profile'),
    mfaEnabled ? getMfaStatus() : Promise.resolve(null),
  ])
  if (mfaStatus && !mfaStatus.success) {
    throw new Error('Failed to load MFA status')
  }

  return (
    <Block title={t('title')} as="h1">
      <ProfilePage version={pakage.version} mfaEnabled={mfaEnabled} mfaActive={mfaStatus?.data ?? false} />
    </Block>
  )
}

export default withAuth(Profile)
