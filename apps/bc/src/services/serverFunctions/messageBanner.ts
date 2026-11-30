'use server'

import { dbActualizedAuth } from '@/services/auth'
import { requireSuperAdmin } from '@/services/permissions/superAdmin'
import { withServerResponse } from '@/utils/serverResponse'
import {
  deleteBanner,
  getBannersForManagement,
  getCurrentBanners,
  saveBanner,
} from '@abc-transitionbascarbone/common/services/serverFunctions/messageBanner'
import type { MessageBannerCommand } from '@abc-transitionbascarbone/common/utils/messageBanner.command'

export const getCurrentMessageBanners = async () =>
  withServerResponse('getCurrentMessageBanners', async () => {
    const session = await dbActualizedAuth()
    return getCurrentBanners(session?.user?.id, session?.user?.environment)
  })

export const getMessageBannersForManagement = async () =>
  withServerResponse('getMessageBannersForManagement', async () => {
    await requireSuperAdmin()
    return getBannersForManagement()
  })

export const saveMessageBannerForManagement = async (input: MessageBannerCommand) =>
  withServerResponse('saveMessageBannerForManagement', async () => {
    await requireSuperAdmin()
    return saveBanner(input)
  })

export const deleteMessageBannerForManagement = async (id: string) =>
  withServerResponse('deleteMessageBannerForManagement', async () => {
    await requireSuperAdmin()
    return deleteBanner(id)
  })
