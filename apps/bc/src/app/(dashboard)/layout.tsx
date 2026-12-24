import MessageBannerPlacement from '@/components/breadcrumbs/MessageBannerPlacement'
import ChecklistButton from '@/components/checklist/ChecklistButton'
import withAuth, { UserSessionProps } from '@/components/hoc/withAuth'
import Navbar from '@/components/navbar/Navbar'
import OrganizationCard, { MembershipBanner } from '@/components/organizationCard/OrganizationCard'
import { getAccountOrganizationVersions } from '@/db/account'
import { getAllowedStudyIdByAccount } from '@/db/study'
import EnvironmentInitializer from '@/environments/core/EnvironmentInitializer'
import DynamicTheme from '@/environments/core/providers/DynamicTheme'
import { getEnvironment } from '@/i18n/environment'
import { isTiltSimplifiedFeatureActive } from '@/services/permissions/environmentFeature'
import { hasAccessToFormation } from '@/services/permissions/formations'
import { getUserActiveAccounts } from '@/services/serverFunctions/user'
import { shouldRenewLicenceText } from '@/utils/organization'
import MessageBanners from '@abc-transitionbascarbone/common/components/MessageBanners'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { getCurrentMessageBanners } from '@abc-transitionbascarbone/common/services/serverFunctions/messageBanner'
import { environmentsWithChecklist } from '@abc-transitionbascarbone/common/utils/environments'
import { Box } from '@mui/material'
import classNames from 'classnames'
import styles from './layout.module.css'

interface Props {
  children: React.ReactNode
}

const NavLayout = async ({ children, user: account }: Props & UserSessionProps) => {
  const environment = await getEnvironment()
  if (account.needsAccountSelection) {
    return <main className={styles.content}>{children}</main>
  }

  const [organizationVersions, studyId, isTiltSimplifiedActive, hasFormation, userAccounts, messageBanners] =
    await Promise.all([
      getAccountOrganizationVersions(account.accountId),
      getAllowedStudyIdByAccount(account),
      isTiltSimplifiedFeatureActive(account.environment),
      hasAccessToFormation(account),
      getUserActiveAccounts(),
      getCurrentMessageBanners(),
    ])
  if (!messageBanners.success) {
    console.error('NavLayout: failed to load message banners', { error: messageBanners.errorMessage })
  }
  const hasMultipleAccounts = userAccounts.success && userAccounts.data.length > 1

  const accountOrganizationVersion = organizationVersions.find(
    (organizationVersion) => organizationVersion.id === account.organizationVersionId,
  )
  const clientId = organizationVersions.find(
    (organizationVersion) => organizationVersion.id !== account.organizationVersionId,
  )?.id

  const shouldDisplayOrgaData =
    !!organizationVersions.find((org) => org.isCR || org.parentId) && account.environment !== Environment.CUT
  const shouldRenewLicenseText = accountOrganizationVersion ? shouldRenewLicenceText(accountOrganizationVersion) : ''

  const withOrganizationCard = shouldDisplayOrgaData

  const hasTrainedUsers = !!accountOrganizationVersion?.userAccounts.some((account) => account.user.level !== null)

  return (
    <DynamicTheme environment={environment}>
      <Box className={classNames('flex-col h100', { [styles.withOrganizationCard]: withOrganizationCard })}>
        <Navbar
          user={account}
          isFootprintsEnabled={isTiltSimplifiedActive}
          hasTrainedUsers={hasTrainedUsers}
          hasFormation={hasFormation}
          hasMultipleAccounts={hasMultipleAccounts}
        />
        {withOrganizationCard && (
          <OrganizationCard
            account={account}
            organizationVersions={organizationVersions}
            shouldDisplayOrgaData={shouldDisplayOrgaData}
          />
        )}
        <MessageBannerPlacement
          banners={
            messageBanners.success || shouldRenewLicenseText ? (
              <MessageBanners
                banners={messageBanners.success ? messageBanners.data : []}
                fallback={
                  shouldRenewLicenseText ? <MembershipBanner shouldRenewLicenseText={shouldRenewLicenseText} /> : null
                }
              />
            ) : null
          }
          className={styles.content}
        >
          {children}
        </MessageBannerPlacement>
        {accountOrganizationVersion && environmentsWithChecklist.includes(accountOrganizationVersion.environment) && (
          <ChecklistButton
            accountOrganizationVersion={accountOrganizationVersion}
            clientId={clientId}
            studyId={studyId}
            userRole={account.role}
            userLevel={account.level}
          />
        )}
        <EnvironmentInitializer user={account} />
      </Box>
    </DynamicTheme>
  )
}

export default withAuth(NavLayout)
