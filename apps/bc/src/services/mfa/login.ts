import 'server-only'

import { acceptMfaLoginCode, getMfaLoginStatus, reserveMfaLoginAttempt } from '@/db/mfa'
import { isMfaEnabled } from '@/services/permissions/mfa'
import { TOTP } from 'otpauth'
import { decryptTotpSecret } from './secret'

export const verifyMfaLogin = async (userId: string, code?: string) => {
  if (!isMfaEnabled()) {
    return
  }
  const status = await getMfaLoginStatus(userId)
  if (!status?.enabledAt) {
    return
  }
  if (!code) {
    throw new Error('MFA_REQUIRED')
  }
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) {
    throw new Error('MFA_INVALID_CODE')
  }

  const mfa = await reserveMfaLoginAttempt(userId)
  const secret = decryptTotpSecret(
    { ciphertext: mfa.secretCiphertext, iv: mfa.secretIv, authTag: mfa.secretAuthTag },
    userId,
  )
  const totp = new TOTP({ secret, algorithm: 'SHA1', digits: 6, period: 30 })
  const timestamp = Date.now()
  const delta = totp.validate({ token: code, timestamp, window: 1 })
  if (delta === null) {
    throw new Error('MFA_INVALID_CODE')
  }
  await acceptMfaLoginCode(userId, mfa.secretCiphertext, totp.counter({ timestamp }) + delta)
}
