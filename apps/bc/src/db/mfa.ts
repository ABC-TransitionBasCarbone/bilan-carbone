import { prismaClient } from '@abc-transitionbascarbone/common/db/client'

export const getMfaReminder = (userId: string) =>
  prismaClient.user.findUniqueOrThrow({
    where: { id: userId },
    select: { mfaReminderAt: true },
  })

export const updateMfaReminder = (userId: string, mfaReminderAt: Date | null) =>
  prismaClient.user.update({
    where: { id: userId },
    data: { mfaReminderAt },
  })
