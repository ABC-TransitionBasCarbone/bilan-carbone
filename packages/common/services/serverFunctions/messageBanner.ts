'use server'

import { dbActualizedAuth } from '@/services/auth'
import { requireSuperAdmin } from '@/services/permissions/superAdmin'
import { withServerResponse } from '@/utils/serverResponse'
import {
  deleteManagedMessageBanner,
  getActiveMessageBanners,
  getManagedMessageBanners,
  saveManagedMessageBanner,
} from '@abc-transitionbascarbone/common/db/db'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import type { MessageBannerCommand } from '@abc-transitionbascarbone/common/utils/messageBanner.command'
import {
  CommonMessageBannerCommandValidation,
  messageBannerEnvironments,
} from '@abc-transitionbascarbone/common/utils/messageBanner.command'

export const getCurrentMessageBanners = async () =>
  withServerResponse('getCurrentMessageBanners', async () => {
    const session = await dbActualizedAuth()
    const userId = session?.user?.id
    const environment = session?.user?.environment
    if (!userId || !environment) {
      console.error('getCurrentMessageBanners: NOT_AUTHORIZED', { userId: userId ?? 'anonymous' })
      throw new Error(NOT_AUTHORIZED)
    }
    return getActiveMessageBanners(environment)
  })

export const getMessageBannersForManagement = async () =>
  withServerResponse('getMessageBannersForManagement', async () => {
    await requireSuperAdmin()
    return getManagedMessageBanners(messageBannerEnvironments)
  })

export const saveMessageBannerForManagement = async (input: MessageBannerCommand) =>
  withServerResponse('saveMessageBannerForManagement', async () => {
    await requireSuperAdmin()
    return saveManagedMessageBanner(messageBannerEnvironments, CommonMessageBannerCommandValidation.parse(input))
  })

export const deleteMessageBannerForManagement = async (id: string) =>
  withServerResponse('deleteMessageBannerForManagement', async () => {
    await requireSuperAdmin()
    return deleteManagedMessageBanner(messageBannerEnvironments, id)
  })
