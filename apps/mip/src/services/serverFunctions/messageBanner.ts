'use server'

import { prismaClient } from '@/db/client'
import { dbActualizedAuth } from '@/services/auth'
import { requireSuperAdmin } from '@/services/permissions/superAdmin'
import { withServerResponse } from '@/utils/serverResponse'
import {
  deleteManagedMessageBanner,
  getActiveMessageBanners,
  getManagedMessageBanners,
  saveManagedMessageBanner,
} from '@abc-transitionbascarbone/common/db/db'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import type { MessageBannerCommand } from '@abc-transitionbascarbone/common/utils/messageBanner.command'
import {
  makeMessageBannerCommandValidation,
  messageBannerEnvironments,
} from '@abc-transitionbascarbone/common/utils/messageBanner.command'

const MIPMessageBannerCommandValidation = makeMessageBannerCommandValidation(messageBannerEnvironments)

export const getMessageBannersForManagement = async () =>
  withServerResponse('getMessageBannersForManagement', async () => {
    await requireSuperAdmin()
    return getManagedMessageBanners(prismaClient, messageBannerEnvironments)
  })

export const saveMessageBannerForManagement = async (input: MessageBannerCommand) =>
  withServerResponse('saveMessageBannerForManagement', async () => {
    await requireSuperAdmin()
    return saveManagedMessageBanner(
      prismaClient,
      messageBannerEnvironments,
      MIPMessageBannerCommandValidation.parse(input),
    )
  })

export const deleteMessageBannerForManagement = async (id: string) =>
  withServerResponse('deleteMessageBannerForManagement', async () => {
    await requireSuperAdmin()
    return deleteManagedMessageBanner(prismaClient, messageBannerEnvironments, id)
  })

export const getCurrentMessageBanners = async () =>
  withServerResponse('getCurrentMessageBanners', async () => {
    const session = await dbActualizedAuth()
    if (!session?.user) {
      console.error('getCurrentMessageBanners: NOT_AUTHORIZED', { userId: 'anonymous' })
      throw new Error(NOT_AUTHORIZED)
    }

    return getActiveMessageBanners(prismaClient, Environment.MIP)
  })
