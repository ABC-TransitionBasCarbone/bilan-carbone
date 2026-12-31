'use server'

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
import { isMfaEnabled } from '@/services/permissions/mfa'
import { withServerResponse } from '@/utils/serverResponse'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { TIME_IN_MS, WEEK } from '@abc-transitionbascarbone/common/utils'
import { Secret, TOTP } from 'otpauth'
import QRCode from 'qrcode'

const MFA_SETUP_VALIDITY_MS = 10 * 60 * 1000
const MFA_ISSUER = 'Bilan Carbone'

const getAuthenticatedUser = async () => {
  const session = await auth()
  if (!isMfaEnabled() || !session?.user?.id || session.user.needsAccountSelection) {
    console.error(`MFA disabled or user not authenticated`, { userId: session?.user?.id })
    throw new Error(NOT_AUTHORIZED)
  }
  return session.user
}

export const getMfaStatus = async () =>
  withServerResponse('getMfaStatus', async () => {
    const user = await getAuthenticatedUser()
    const status = await getMfaLoginStatus(user.id)
    return !!status?.enabledAt
  })

export const shouldDisplayMfaPrompt = async () =>
  withServerResponse('shouldDisplayMfaPrompt', async () => {
    const user = await getAuthenticatedUser()
    const { mfaReminderAt } = await getMfaReminder(user.id)
    // A null date means the user dismissed the prompt without a reminder.
    return !!mfaReminderAt && mfaReminderAt.getTime() <= Date.now()
  })

export const dismissMfaPrompt = async () =>
  withServerResponse('dismissMfaPrompt', async () => {
    const user = await getAuthenticatedUser()
    await updateMfaReminder(user.id, null)
  })

export const delayMfaPrompt = async () =>
  withServerResponse('delayMfaPrompt', async () => {
    const user = await getAuthenticatedUser()
    await updateMfaReminder(user.id, new Date(Date.now() + WEEK * TIME_IN_MS))
  })

export const startMfaSetup = async () =>
  withServerResponse('startMfaSetup', async () => {
    const user = await getAuthenticatedUser()
    const totp = new TOTP({
      issuer: MFA_ISSUER,
      label: user.email,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: new Secret({ size: 20 }),
    })
    const encryptedSecret = encryptTotpSecret(totp.secret.base32, user.id)
    const setupExpiresAt = new Date(Date.now() + MFA_SETUP_VALIDITY_MS)
    const qrCodeDataUrl = await QRCode.toDataURL(totp.toString())

    await savePendingMfaSetup(user.id, encryptedSecret, setupExpiresAt)

    return { qrCodeDataUrl, setupExpiresAt: setupExpiresAt.toISOString() }
  })

export const confirmMfaSetup = async (code: string) =>
  withServerResponse('confirmMfaSetup', async () => {
    const user = await getAuthenticatedUser()
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      throw new Error('Invalid MFA code')
    }

    const pending = await reserveMfaSetupAttempt(user.id)
    const secret = decryptTotpSecret(
      { ciphertext: pending.secretCiphertext, iv: pending.secretIv, authTag: pending.secretAuthTag },
      user.id,
    )
    const totp = new TOTP({ secret, algorithm: 'SHA1', digits: 6, period: 30 })
    const timestamp = Date.now()
    const delta = totp.validate({ token: code, timestamp, window: 1 })
    if (delta === null) {
      throw new Error('Invalid MFA code')
    }
    await enablePendingMfa(user.id, pending.secretCiphertext, totp.counter({ timestamp }) + delta)
  })
