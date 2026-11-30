'use server'

import { dbActualizedAuth } from '@/services/auth'
import { withServerResponse } from '@/utils/serverResponse'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import {
  deleteMessageBannerForManagement as commonDeleteMessageBannerForManagement,
  getCurrentMessageBanners as commonGetCurrentMessageBanners,
  getMessageBannersForManagement as commonGetMessageBannersForManagement,
  saveMessageBannerForManagement as commonSaveMessageBannerForManagement,
} from '@abc-transitionbascarbone/common/services/serverFunctions/messageBanner'
import type { MessageBannerCommand } from '@abc-transitionbascarbone/common/utils/messageBanner.command'
import { requireSuperAdmin } from '../permissions/superAdmin'

export const getCurrentMessageBanners = async () =>
  withServerResponse('getCurrentMessageBanners', async () => {
    const session = await dbActualizedAuth()
    if (!session?.user) {
      console.error('getCurrentMessageBanners: NOT_AUTHORIZED', { userId: 'anonymous' })
      throw new Error(NOT_AUTHORIZED)
    }

    return commonGetCurrentMessageBanners(session.user.environment)
  })

export const getMessageBannersForManagement = async () =>
  withServerResponse('getMessageBannersForManagement', async () => {
    await requireSuperAdmin()
    return commonGetMessageBannersForManagement()
  })

export const saveMessageBannerForManagement = async (input: MessageBannerCommand) =>
  withServerResponse('saveMessageBannerForManagement', async () => {
    await requireSuperAdmin()
    return commonSaveMessageBannerForManagement(input)
  })

export const deleteMessageBannerForManagement = async (id: string) =>
  withServerResponse('deleteMessageBannerForManagement', async () => {
    await requireSuperAdmin()
    return commonDeleteMessageBannerForManagement(id)
  })
