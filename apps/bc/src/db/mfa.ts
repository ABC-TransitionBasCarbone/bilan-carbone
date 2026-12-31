import { Prisma } from '@abc-transitionbascarbone/common/db'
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

export const reserveMfaSetupAttempt = (userId: string) =>
  prismaClient.$transaction(
    async (transaction) => {
      const now = new Date()
      const pending = await transaction.userMfa.findUnique({ where: { userId } })
      if (!pending || pending.enabledAt || !pending.setupExpiresAt || pending.setupExpiresAt <= now) {
        throw new Error('MFA setup is missing or expired')
      }

      const withinWindow = pending.setupAttemptsUntil && pending.setupAttemptsUntil > now
      if (withinWindow && pending.setupAttempts >= 5) {
        throw new Error('Too many MFA setup attempts')
      }
      await transaction.userMfa.update({
        where: { userId },
        data: {
          setupAttempts: withinWindow ? pending.setupAttempts + 1 : 1,
          setupAttemptsUntil: withinWindow ? pending.setupAttemptsUntil : new Date(now.getTime() + 10 * 60 * 1000),
        },
      })
      return pending
    },
    { isolationLevel: 'Serializable' },
  )

export const enablePendingMfa = (userId: string, secretCiphertext: string) =>
  prismaClient.$transaction(async (transaction) => {
    const now = new Date()
    try {
      await transaction.userMfa.update({
        where: {
          userId,
          enabledAt: null,
          setupExpiresAt: { gt: now },
          secretCiphertext,
        },
        data: { enabledAt: now, setupExpiresAt: null },
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new Error('MFA setup is missing, expired or changed')
      }
      throw error
    }
    await transaction.user.update({ where: { id: userId }, data: { mfaReminderAt: null } })
  })
