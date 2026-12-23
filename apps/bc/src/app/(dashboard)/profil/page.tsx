import withAuth from '@/components/hoc/withAuth'
import ProfilePage from '@/components/pages/Profile'
import { isMfaEnabled } from '@/services/permissions/mfa'
import Block from '@abc-transitionbascarbone/common/components/base/Block'
import { useTranslations } from 'next-intl'
import pakage from '../../../../package.json'

const Profile = () => {
  const t = useTranslations('profile')
  return (
    <Block title={t('title')} as="h1">
      <ProfilePage version={pakage.version} mfaEnabled={isMfaEnabled()} />
    </Block>
  )
}

export default withAuth(Profile)
