import {
  enablePendingMfa,
  getMfaLoginStatus,
  getMfaReminder,
  reserveMfaSetupAttempt,
  savePendingMfaSetup,
  updateMfaReminder,
} from '@/db/mfa'
import { auth } from '@/services/auth'
import { decryptTotpSecret, encryptTotpSecret } from '@/services/mfa/secret'
import { getMockedDbActualizedAuth } from '@/tests/utils/models/user'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { TOTP } from 'otpauth'
import QRCode from 'qrcode'
import {
  confirmMfaSetup,
  delayMfaPrompt,
  dismissMfaPrompt,
  getMfaStatus,
  shouldDisplayMfaPrompt,
  startMfaSetup,
} from './mfa'

jest.mock('@/db/mfa', () => ({
  enablePendingMfa: jest.fn(),
  getMfaLoginStatus: jest.fn(),
  getMfaReminder: jest.fn(),
  reserveMfaSetupAttempt: jest.fn(),
  savePendingMfaSetup: jest.fn(),
  updateMfaReminder: jest.fn(),
}))
jest.mock('@/services/auth', () => ({ auth: jest.fn() }))
jest.mock('qrcode', () => ({
  toDataURL: jest.fn().mockResolvedValue('data:image/png;base64,qr-code'),
}))
jest.mock('@/utils/serverResponse', () => ({
  withServerResponse: async (_name: string, fn: () => Promise<unknown>) => {
    try {
      return { success: true, data: await fn() }
    } catch (error) {
      return { success: false, errorMessage: error instanceof Error ? error.message : 'Unknown error' }
    }
  },
}))

const mockAuth = jest.mocked(auth)
const mockGetMfaReminder = jest.mocked(getMfaReminder)
const mockSavePendingMfaSetup = jest.mocked(savePendingMfaSetup)
const mockUpdateMfaReminder = jest.mocked(updateMfaReminder)
const mockReserveMfaSetupAttempt = jest.mocked(reserveMfaSetupAttempt)
const mockEnablePendingMfa = jest.mocked(enablePendingMfa)

describe('MFA reminder', () => {
  const now = new Date('2026-01-01T12:00:00Z')
  const originalEncryptionKey = process.env.MFA_ENCRYPTION_KEY

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now)
    jest.clearAllMocks()
    process.env.MFA_ENABLED = 'true'
    process.env.MFA_ENCRYPTION_KEY = 'ab'.repeat(32)
    mockAuth.mockResolvedValue(getMockedDbActualizedAuth(undefined, { id: 'user-id', email: 'user@example.com' }))
  })

  afterEach(() => {
    delete process.env.MFA_ENABLED
    if (originalEncryptionKey === undefined) {
      delete process.env.MFA_ENCRYPTION_KEY
    } else {
      process.env.MFA_ENCRYPTION_KEY = originalEncryptionKey
    }
    jest.useRealTimers()
  })

  it.each([
    [null, false],
    [{ enabledAt: null }, false],
    [{ enabledAt: new Date('2026-01-01T10:00:00Z') }, true],
  ])('returns the authenticated user MFA status', async (status, expected) => {
    jest.mocked(getMfaLoginStatus).mockResolvedValueOnce(status)
    await expect(getMfaStatus()).resolves.toEqual({ success: true, data: expected })
    expect(getMfaLoginStatus).toHaveBeenCalledWith('user-id')
  })

  it('reports a failure when the MFA status cannot be loaded', async () => {
    jest.mocked(getMfaLoginStatus).mockRejectedValueOnce(new Error('Database unavailable'))
    await expect(getMfaStatus()).resolves.toEqual({ success: false, errorMessage: 'Database unavailable' })
  })

  it.each([
    [null, false],
    [new Date('2026-01-01T11:59:59Z'), true],
    [new Date('2026-01-01T12:00:00Z'), true],
    [new Date('2026-01-01T12:00:01Z'), false],
  ])('shows the prompt based on the saved reminder date', async (mfaReminderAt, expected) => {
    mockGetMfaReminder.mockResolvedValue({ mfaReminderAt })
    await expect(shouldDisplayMfaPrompt()).resolves.toEqual({ success: true, data: expected })
    expect(mockGetMfaReminder).toHaveBeenCalledWith('user-id')
  })

  it('saves a reminder exactly one week later for the authenticated user', async () => {
    await expect(delayMfaPrompt()).resolves.toEqual({ success: true, data: undefined })
    expect(mockUpdateMfaReminder).toHaveBeenCalledWith('user-id', new Date('2026-01-08T12:00:00Z'))
  })

  it('does not show the prompt again after dismissal', async () => {
    await expect(dismissMfaPrompt()).resolves.toEqual({ success: true, data: undefined })
    expect(mockUpdateMfaReminder).toHaveBeenCalledWith('user-id', null)
  })

  it('creates an encrypted pending setup and returns its QR code', async () => {
    const result = await startMfaSetup()

    expect(result).toEqual({
      success: true,
      data: {
        qrCodeDataUrl: 'data:image/png;base64,qr-code',
        setupExpiresAt: '2026-01-01T12:10:00.000Z',
      },
    })

    const [userId, encryptedSecret, setupExpiresAt] = mockSavePendingMfaSetup.mock.calls[0]
    const uri = jest.mocked(QRCode.toDataURL).mock.calls[0][0]
    if (typeof uri !== 'string') {
      throw new Error('Expected a TOTP URI')
    }
    const secretFromQr = new URL(uri).searchParams.get('secret')

    expect(userId).toBe('user-id')
    expect(setupExpiresAt).toEqual(new Date('2026-01-01T12:10:00.000Z'))
    expect(secretFromQr).toBe(decryptTotpSecret(encryptedSecret, userId))
  })

  it('confirms the current code for the encrypted pending secret', async () => {
    const secret = 'JBSWY3DPEHPK3PXP'
    const encrypted = encryptTotpSecret(secret, 'user-id')
    mockReserveMfaSetupAttempt.mockResolvedValueOnce({
      userId: 'user-id',
      secretCiphertext: encrypted.ciphertext,
      secretIv: encrypted.iv,
      secretAuthTag: encrypted.authTag,
      enabledAt: null,
      setupExpiresAt: new Date('2026-01-01T12:10:00Z'),
      setupAttempts: 0,
      setupAttemptsUntil: null,
      loginAttempts: 0,
      loginAttemptsUntil: null,
      lastLoginCounter: null,
      createdAt: now,
      updatedAt: now,
    })
    const code = new TOTP({ secret }).generate()

    await expect(confirmMfaSetup(code)).resolves.toEqual({ success: true, data: undefined })
    expect(mockEnablePendingMfa).toHaveBeenCalledWith('user-id', encrypted.ciphertext, new TOTP({ secret }).counter())
  })

  it('does not activate MFA with an incorrect code', async () => {
    const encrypted = encryptTotpSecret('JBSWY3DPEHPK3PXP', 'user-id')
    mockReserveMfaSetupAttempt.mockResolvedValueOnce({
      userId: 'user-id',
      secretCiphertext: encrypted.ciphertext,
      secretIv: encrypted.iv,
      secretAuthTag: encrypted.authTag,
      enabledAt: null,
      setupExpiresAt: new Date('2026-01-01T12:10:00Z'),
      setupAttempts: 0,
      setupAttemptsUntil: null,
      loginAttempts: 0,
      loginAttemptsUntil: null,
      lastLoginCounter: null,
      createdAt: now,
      updatedAt: now,
    })
    await expect(confirmMfaSetup('000000')).resolves.toEqual({
      success: false,
      errorMessage: 'Invalid MFA code',
    })
    expect(mockEnablePendingMfa).not.toHaveBeenCalled()
  })

  it('rejects malformed or unauthorized confirmation before reserving an attempt', async () => {
    await expect(confirmMfaSetup('12')).resolves.toEqual({ success: false, errorMessage: 'Invalid MFA code' })
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    mockAuth.mockResolvedValue(null)
    await expect(confirmMfaSetup('123456')).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    expect(mockReserveMfaSetupAttempt).not.toHaveBeenCalled()
    jest.restoreAllMocks()
  })

  it('rejects reminders when MFA is disabled or the user is not authenticated', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    process.env.MFA_ENABLED = 'false'
    await expect(getMfaStatus()).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    await expect(delayMfaPrompt()).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    await expect(startMfaSetup()).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    process.env.MFA_ENABLED = 'true'
    mockAuth.mockResolvedValue(null)
    await expect(getMfaStatus()).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    await expect(delayMfaPrompt()).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    await expect(startMfaSetup()).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    mockAuth.mockResolvedValue(getMockedDbActualizedAuth(undefined, { needsAccountSelection: true }))
    await expect(getMfaStatus()).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    await expect(delayMfaPrompt()).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    await expect(startMfaSetup()).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    expect(mockUpdateMfaReminder).not.toHaveBeenCalled()
    expect(getMfaLoginStatus).not.toHaveBeenCalled()
    expect(mockSavePendingMfaSetup).not.toHaveBeenCalled()
    jest.restoreAllMocks()
  })

  it('reports a storage failure instead of dismissing the prompt', async () => {
    mockUpdateMfaReminder.mockRejectedValueOnce(new Error('Database unavailable'))
    await expect(delayMfaPrompt()).resolves.toEqual({ success: false, errorMessage: 'Database unavailable' })
  })
})
