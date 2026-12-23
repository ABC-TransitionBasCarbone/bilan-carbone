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

export const savePendingMfaSetup = (
  userId: string,
  encrypted: { ciphertext: string; iv: string; authTag: string },
  setupExpiresAt: Date,
) =>
  prismaClient.$transaction(
    async (transaction) => {
      const currentMfa = await transaction.userMfa.findUnique({
        where: { userId },
        select: { enabledAt: true },
      })
      if (currentMfa?.enabledAt) {
        throw new Error('MFA is already enabled')
      }

      await transaction.userMfa.upsert({
        where: { userId },
        update: {
          secretCiphertext: encrypted.ciphertext,
          secretIv: encrypted.iv,
          secretAuthTag: encrypted.authTag,
          enabledAt: null,
          setupExpiresAt,
        },
        create: {
          userId,
          secretCiphertext: encrypted.ciphertext,
          secretIv: encrypted.iv,
          secretAuthTag: encrypted.authTag,
          setupExpiresAt,
        },
      })
    },
    { isolationLevel: 'Serializable' },
  )
