import {
  deleteManagedMessageBanner,
  getActiveMessageBanners,
  getManagedMessageBanners,
  saveManagedMessageBanner,
} from '@abc-transitionbascarbone/common/db/db'
import type { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import type { MessageBannerCommand } from '@abc-transitionbascarbone/common/utils/messageBanner.command'
import {
  CommonMessageBannerCommandValidation,
  messageBannerEnvironments,
} from '@abc-transitionbascarbone/common/utils/messageBanner.command'

export const getCurrentBanners = async (userId: string | undefined, environment: Environment | undefined) => {
  if (!userId || !environment) {
    console.error('getCurrentBanners: NOT_AUTHORIZED', { userId: userId ?? 'anonymous' })
    throw new Error(NOT_AUTHORIZED)
  }
  return getActiveMessageBanners(environment)
}

export const getBannersForManagement = async () => getManagedMessageBanners(messageBannerEnvironments)

export const saveBanner = async (input: MessageBannerCommand) =>
  saveManagedMessageBanner(messageBannerEnvironments, CommonMessageBannerCommandValidation.parse(input))

export const deleteBanner = async (id: string) => deleteManagedMessageBanner(messageBannerEnvironments, id)
