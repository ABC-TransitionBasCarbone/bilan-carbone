jest.mock('server-only', () => ({}))

import { decryptTotpSecret, encryptTotpSecret } from './secret'

describe('TOTP secret encryption', () => {
  const validKey = 'ab'.repeat(32)
  const originalKey = process.env.MFA_ENCRYPTION_KEY

  beforeEach(() => {
    process.env.MFA_ENCRYPTION_KEY = validKey
  })

  afterAll(() => {
    if (originalKey === undefined) {
      delete process.env.MFA_ENCRYPTION_KEY
    } else {
      process.env.MFA_ENCRYPTION_KEY = originalKey
    }
  })

  it('encrypts and decrypts a secret for its owning user', () => {
    const encrypted = encryptTotpSecret('TOTP-SECRET', 'user-1')

    expect(encrypted.ciphertext).not.toContain('TOTP-SECRET')
    expect(decryptTotpSecret(encrypted, 'user-1')).toBe('TOTP-SECRET')
  })

  it('rejects decryption for another user or modified encrypted data', () => {
    const encrypted = encryptTotpSecret('TOTP-SECRET', 'user-1')

    expect(() => decryptTotpSecret(encrypted, 'user-2')).toThrow()
    expect(() => decryptTotpSecret({ ...encrypted, authTag: Buffer.alloc(16).toString('base64') }, 'user-1')).toThrow()
  })

  it('rejects decryption with a different valid encryption key', () => {
    const encrypted = encryptTotpSecret('TOTP-SECRET', 'user-1')
    process.env.MFA_ENCRYPTION_KEY = 'cd'.repeat(32)

    expect(() => decryptTotpSecret(encrypted, 'user-1')).toThrow()
  })

  it('rejects missing or malformed encryption keys and invalid encrypted fields', () => {
    process.env.MFA_ENCRYPTION_KEY = 'not-a-key'
    expect(() => encryptTotpSecret('TOTP-SECRET', 'user-1')).toThrow('MFA_ENCRYPTION_KEY')
    process.env.MFA_ENCRYPTION_KEY = validKey
    expect(() => decryptTotpSecret({ ciphertext: '!', iv: '', authTag: '' }, 'user-1')).toThrow(
      'Invalid encrypted TOTP',
    )
  })
})
