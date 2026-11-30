import {
  deleteManagedMessageBanner,
  getActiveMessageBanners as dbGetActiveMessageBanners,
  getManagedMessageBanners,
  saveManagedMessageBanner,
} from '@abc-transitionbascarbone/common/db/db'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import type { MessageBannerCommand } from '@abc-transitionbascarbone/common/utils/messageBanner.command'
import {
  makeMessageBannerCommandValidation,
  messageBannerEnvironments,
} from '@abc-transitionbascarbone/common/utils/messageBanner.command'

const MessageBannerCommandValidation = makeMessageBannerCommandValidation(messageBannerEnvironments)

export const getCurrentMessageBanners = (environment: Environment) => dbGetActiveMessageBanners(environment)

export const getMessageBannersForManagement = () => getManagedMessageBanners(messageBannerEnvironments)

export const saveMessageBannerForManagement = (input: MessageBannerCommand) =>
  saveManagedMessageBanner(messageBannerEnvironments, MessageBannerCommandValidation.parse(input))

export const deleteMessageBannerForManagement = (id: string) =>
  deleteManagedMessageBanner(messageBannerEnvironments, id)
