'use server'

import { getMfaReminder, updateMfaReminder } from '@/db/mfa'
import { auth } from '@/services/auth'
import { isMfaEnabled } from '@/services/permissions/mfa'
import { withServerResponse } from '@/utils/serverResponse'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { TIME_IN_MS, WEEK } from '@abc-transitionbascarbone/common/utils'

const getAuthenticatedUserId = async () => {
  const session = await auth()
  if (!isMfaEnabled() || !session?.user?.id || session.user.needsAccountSelection) {
    console.error(`MFA disabled or user not authenticated`, { userId: session?.user?.id })
    throw new Error(NOT_AUTHORIZED)
  }
  return session.user.id
}

export const shouldDisplayMfaPrompt = async () =>
  withServerResponse('shouldDisplayMfaPrompt', async () => {
    const userId = await getAuthenticatedUserId()
    const { mfaReminderAt } = await getMfaReminder(userId)
    // A null date means the user dismissed the prompt without a reminder.
    return !!mfaReminderAt && mfaReminderAt.getTime() <= Date.now()
  })

export const dismissMfaPrompt = async () =>
  withServerResponse('dismissMfaPrompt', async () => {
    const userId = await getAuthenticatedUserId()
    await updateMfaReminder(userId, null)
  })

export const delayMfaPrompt = async () =>
  withServerResponse('delayMfaPrompt', async () => {
    const userId = await getAuthenticatedUserId()
    await updateMfaReminder(userId, new Date(Date.now() + WEEK * TIME_IN_MS))
  })
