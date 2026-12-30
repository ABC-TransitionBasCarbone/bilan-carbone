import { acceptMfaLoginCode, getMfaLoginStatus, reserveMfaLoginAttempt } from '@/db/mfa'
import { TOTP } from 'otpauth'
import { verifyMfaLogin } from './login'
import { encryptTotpSecret } from './secret'

jest.mock('server-only', () => ({}))
jest.mock('@/db/mfa', () => ({
  acceptMfaLoginCode: jest.fn(),
  getMfaLoginStatus: jest.fn(),
  reserveMfaLoginAttempt: jest.fn(),
}))

describe('MFA sign-in verification', () => {
  const now = new Date('2026-12-30T10:00:00Z')
  const secret = 'JBSWY3DPEHPK3PXP'
  const originalFlag = process.env.MFA_ENABLED
  const originalKey = process.env.MFA_ENCRYPTION_KEY

  beforeEach(() => {
    jest.resetAllMocks()
    jest.useFakeTimers().setSystemTime(now)
    process.env.MFA_ENABLED = 'true'
    process.env.MFA_ENCRYPTION_KEY = 'ab'.repeat(32)
    const encrypted = encryptTotpSecret(secret, 'user-1')
    jest.mocked(getMfaLoginStatus).mockResolvedValue({ enabledAt: now })
    jest.mocked(reserveMfaLoginAttempt).mockResolvedValue({
      userId: 'user-1',
      secretCiphertext: encrypted.ciphertext,
      secretIv: encrypted.iv,
      secretAuthTag: encrypted.authTag,
      enabledAt: now,
      setupExpiresAt: null,
      setupAttempts: 0,
      setupAttemptsUntil: null,
      loginAttempts: 0,
      loginAttemptsUntil: null,
      lastLoginCounter: null,
      createdAt: now,
      updatedAt: now,
    })
  })

  afterEach(() => {
    jest.useRealTimers()
    if (originalFlag === undefined) {
      delete process.env.MFA_ENABLED
    } else {
      process.env.MFA_ENABLED = originalFlag
    }
    if (originalKey === undefined) {
      delete process.env.MFA_ENCRYPTION_KEY
    } else {
      process.env.MFA_ENCRYPTION_KEY = originalKey
    }
  })

  it('does not query MFA when the feature is disabled', async () => {
    process.env.MFA_ENABLED = 'false'
    await expect(verifyMfaLogin('user-1')).resolves.toBeUndefined()
    expect(getMfaLoginStatus).not.toHaveBeenCalled()
  })

  it.each([null, { enabledAt: null }])('does not challenge users without enabled MFA', async (status) => {
    jest.mocked(getMfaLoginStatus).mockResolvedValue(status)
    await expect(verifyMfaLogin('user-1')).resolves.toBeUndefined()
    expect(reserveMfaLoginAttempt).not.toHaveBeenCalled()
  })

  it('requires a code without consuming an attempt when it is absent', async () => {
    await expect(verifyMfaLogin('user-1')).rejects.toThrow('MFA_REQUIRED')
    expect(reserveMfaLoginAttempt).not.toHaveBeenCalled()
  })

  it('rejects malformed codes before reserving an attempt', async () => {
    await expect(verifyMfaLogin('user-1', '12345')).rejects.toThrow('MFA_INVALID_CODE')
    expect(reserveMfaLoginAttempt).not.toHaveBeenCalled()
  })

  it('consumes an attempt but does not accept an incorrect code', async () => {
    await expect(verifyMfaLogin('user-1', '000000')).rejects.toThrow('MFA_INVALID_CODE')
    expect(reserveMfaLoginAttempt).toHaveBeenCalledWith('user-1')
    expect(acceptMfaLoginCode).not.toHaveBeenCalled()
  })

  it('accepts a valid code and records its counter', async () => {
    const totp = new TOTP({ secret })
    await expect(verifyMfaLogin('user-1', totp.generate())).resolves.toBeUndefined()
    expect(acceptMfaLoginCode).toHaveBeenCalledWith('user-1', expect.any(String), totp.counter())
  })

  it('preserves the counter for codes accepted in the adjacent time window', async () => {
    const totp = new TOTP({ secret })
    const previousCode = totp.generate({ timestamp: now.getTime() - 30000 })
    await verifyMfaLogin('user-1', previousCode)
    expect(acceptMfaLoginCode).toHaveBeenCalledWith('user-1', expect.any(String), totp.counter() - 1)
  })

  it('refuses verification when the attempt limit has been reached', async () => {
    jest.mocked(reserveMfaLoginAttempt).mockRejectedValueOnce(new Error('MFA_TOO_MANY_ATTEMPTS'))
    await expect(verifyMfaLogin('user-1', '123456')).rejects.toThrow('MFA_TOO_MANY_ATTEMPTS')
    expect(acceptMfaLoginCode).not.toHaveBeenCalled()
  })

  it('rejects a code if the atomic counter update fails', async () => {
    jest.mocked(acceptMfaLoginCode).mockRejectedValueOnce(new Error('MFA_INVALID_CODE'))
    await expect(verifyMfaLogin('user-1', new TOTP({ secret }).generate())).rejects.toThrow('MFA_INVALID_CODE')
  })
})
