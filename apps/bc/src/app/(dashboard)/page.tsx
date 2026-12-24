import ActualitiesCards from '@/components/actuality/ActualitiesCards'
import withAuth, { UserSessionProps } from '@/components/hoc/withAuth'
import UserFeedback from '@/components/home/UserFeedback'
import UserView from '@/components/home/UserView'
import MfaPrompt from '@/components/mfa/MfaPrompt'
import Onboarding from '@/components/onboarding/Onboarding'
import { getOrganizationVersionById } from '@/db/organization'
import DynamicComponent from '@/environments/core/utils/DynamicComponent'
import { default as CUTLogosHome } from '@/environments/cut/home/LogosHome'
import { isMfaEnabled } from '@/services/permissions/mfa'
import { shouldDisplayMfaPrompt } from '@/services/serverFunctions/mfa'
import { displayFeedBackForm } from '@/services/serverFunctions/user'
import Block from '@abc-transitionbascarbone/common/components/base/Block'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { environmentWithOnboarding } from '@abc-transitionbascarbone/common/utils/environments'
import { UserSession } from 'next-auth'
import dynamic from 'next/dynamic'

const ClicksonUserView = dynamic(() => import('@/environments/clickson/home/UserView'))
const FooterClickson = dynamic(() => import('@/environments/clickson/layout/Footer'))
const FooterCut = dynamic(() => import('@/environments/cut/layout/Footer'))
const SimplifiedUserView = dynamic(() => import('@/environments/simplified/home/UserView'))

export const revalidate = 0

const Home = async ({ user: account }: UserSessionProps) => {
  const [userOrganizationVersion, displayFeedback, mfaPrompt] = await Promise.all([
    getOrganizationVersionById(account.organizationVersionId),
    displayFeedBackForm(),
    isMfaEnabled() ? shouldDisplayMfaPrompt() : Promise.resolve(null),
  ])

  if (mfaPrompt && !mfaPrompt.success) {
    console.error('Home: failed to load MFA reminder', { error: mfaPrompt.errorMessage })
  }

  const showOnboarding =
    userOrganizationVersion &&
    !userOrganizationVersion.onboarded &&
    environmentWithOnboarding.includes(userOrganizationVersion.environment)
  const showMfa = !showOnboarding && !!mfaPrompt?.success && mfaPrompt.data

  const isTrainedOrWithoutOrga = (account: UserSession) => account.level || !account.organizationVersionId

  return (
    <>
      <Block>
        <DynamicComponent
          environmentComponents={{
            [Environment.TILT]: isTrainedOrWithoutOrga(account) ? (
              <UserView account={account} />
            ) : (
              <SimplifiedUserView account={account} />
            ),
            [Environment.CUT]: <SimplifiedUserView account={account} />,
            [Environment.CLICKSON]: <ClicksonUserView account={account} />,
          }}
          defaultComponent={<UserView account={account} />}
          forceEnvironment={account.environment}
        />
        <ActualitiesCards environment={account.environment} />
        <CUTLogosHome user={account} />

        {showOnboarding && <Onboarding user={account} organizationVersion={userOrganizationVersion!} />}
        {showMfa ? (
          <MfaPrompt>
            {displayFeedback.success && displayFeedback.data && <UserFeedback environment={account.environment} />}
          </MfaPrompt>
        ) : (
          displayFeedback.success && displayFeedback.data && <UserFeedback environment={account.environment} />
        )}
      </Block>
      <DynamicComponent
        environmentComponents={{
          [Environment.CUT]: <FooterCut />,
          [Environment.CLICKSON]: <FooterClickson />,
        }}
      />
    </>
  )
}

export default withAuth(Home)
