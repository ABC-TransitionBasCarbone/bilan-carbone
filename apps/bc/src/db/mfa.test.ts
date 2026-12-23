import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { savePendingMfaSetup } from './mfa'

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: { $transaction: jest.fn() },
}))

const transactionClient = {
  userMfa: {
    findUnique: jest.fn(),
    upsert: jest.fn(),
  },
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
