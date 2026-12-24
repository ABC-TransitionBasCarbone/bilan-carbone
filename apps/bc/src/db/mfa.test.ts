import { Prisma } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { enablePendingMfa, reserveMfaSetupAttempt, savePendingMfaSetup } from './mfa'

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: { $transaction: jest.fn() },
}))

const transactionClient = {
  userMfa: {
    findUnique: jest.fn(),
    upsert: jest.fn(),
    update: jest.fn(),
  },
  user: { update: jest.fn() },
}
const mockTransaction = prismaClient.$transaction as jest.Mock

describe('savePendingMfaSetup', () => {
  const userId = 'user-1'
  const encrypted = {
    ciphertext: 'encrypted-secret',
    iv: 'encoded-iv',
    authTag: 'encoded-tag',
  }
  const setupExpiresAt = new Date('2026-01-01T12:10:00Z')

  beforeEach(() => {
    jest.clearAllMocks()
    mockTransaction.mockImplementation(async (callback) => callback(transactionClient))
    transactionClient.userMfa.findUnique.mockResolvedValue({ enabledAt: null })
    transactionClient.userMfa.upsert.mockResolvedValue(undefined)
  })

  describe('MFA setup confirmation', () => {
    const now = new Date('2026-01-01T12:00:00Z')
    const pending = {
      userId: 'user-1',
      enabledAt: null,
      setupExpiresAt: new Date('2026-01-01T12:10:00Z'),
      setupAttempts: 4,
      setupAttemptsUntil: new Date('2026-01-01T12:05:00Z'),
    }

    beforeEach(() => {
      jest.useFakeTimers().setSystemTime(now)
      jest.clearAllMocks()
      mockTransaction.mockImplementation(async (callback) => callback(transactionClient))
      transactionClient.userMfa.findUnique.mockResolvedValue(pending)
      transactionClient.userMfa.update.mockResolvedValue(undefined)
    })

    afterEach(() => jest.useRealTimers())

    it('reserves an attempt in a serializable transaction', async () => {
      await reserveMfaSetupAttempt('user-1')

      expect(transactionClient.userMfa.update).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        data: { setupAttempts: 5, setupAttemptsUntil: pending.setupAttemptsUntil },
      })
      expect(mockTransaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' })
    })

    it('blocks further attempts during the window', async () => {
      transactionClient.userMfa.findUnique.mockResolvedValue({ ...pending, setupAttempts: 5 })
      await expect(reserveMfaSetupAttempt('user-1')).rejects.toThrow('Too many MFA setup attempts')
      expect(transactionClient.userMfa.update).not.toHaveBeenCalled()
    })

    it('starts a new attempt window after the previous window expires', async () => {
      transactionClient.userMfa.findUnique.mockResolvedValue({ ...pending, setupAttemptsUntil: now, setupAttempts: 5 })
      await reserveMfaSetupAttempt('user-1')
      expect(transactionClient.userMfa.update).toHaveBeenCalledWith({
        where: { userId: 'user-1' },
        data: { setupAttempts: 1, setupAttemptsUntil: new Date('2026-01-01T12:10:00Z') },
      })
    })

    it.each([null, { ...pending, enabledAt: now }, { ...pending, setupExpiresAt: now }])(
      'rejects a missing, enabled, or expired setup',
      async (setup) => {
        transactionClient.userMfa.findUnique.mockResolvedValue(setup)
        await expect(reserveMfaSetupAttempt('user-1')).rejects.toThrow('MFA setup is missing or expired')
        expect(transactionClient.userMfa.update).not.toHaveBeenCalled()
      },
    )

    it('only activates the same unexpired secret and clears its reminder', async () => {
      await enablePendingMfa('user-1', 'ciphertext')
      expect(transactionClient.userMfa.update).toHaveBeenCalledWith({
        where: { userId: 'user-1', enabledAt: null, setupExpiresAt: { gt: now }, secretCiphertext: 'ciphertext' },
        data: { enabledAt: now, setupExpiresAt: null },
      })
      expect(transactionClient.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { mfaReminderAt: null },
      })
    })

    it('does not clear the reminder if the pending secret changed or expired', async () => {
      transactionClient.userMfa.update.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Record not found', { code: 'P2025', clientVersion: '7.10.1' }),
      )
      await expect(enablePendingMfa('user-1', 'old-secret')).rejects.toThrow('MFA setup is missing, expired or changed')
      expect(transactionClient.user.update).not.toHaveBeenCalled()
    })

    it('propagates other database failures', async () => {
      transactionClient.userMfa.update.mockRejectedValueOnce(new Error('Database unavailable'))
      await expect(enablePendingMfa('user-1', 'ciphertext')).rejects.toThrow('Database unavailable')
      expect(transactionClient.user.update).not.toHaveBeenCalled()
    })
  })

  it('creates or replaces only a pending MFA setup', async () => {
    await savePendingMfaSetup(userId, encrypted, setupExpiresAt)

    expect(transactionClient.userMfa.findUnique).toHaveBeenCalledWith({
      where: { userId },
      select: { enabledAt: true },
    })
    expect(transactionClient.userMfa.upsert).toHaveBeenCalledWith({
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
    expect(mockTransaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' })
  })

  it('does not replace an already enabled MFA secret', async () => {
    transactionClient.userMfa.findUnique.mockResolvedValue({ enabledAt: new Date() })

    await expect(savePendingMfaSetup(userId, encrypted, setupExpiresAt)).rejects.toThrow('MFA is already enabled')
    expect(transactionClient.userMfa.upsert).not.toHaveBeenCalled()
  })
})
