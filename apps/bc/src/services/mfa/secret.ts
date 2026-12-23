import 'server-only'

import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

const AES_256_GCM = 'aes-256-gcm'
const IV_LENGTH = 12
const AUTH_TAG_LENGTH = 16
const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/

export interface EncryptedTotpSecret {
  ciphertext: string
  iv: string
  authTag: string
}

const getEncryptionKey = () => {
  const key = process.env.MFA_ENCRYPTION_KEY
  if (!key || !/^[\da-fA-F]{64}$/.test(key)) {
    throw new Error('MFA_ENCRYPTION_KEY must be configured as 64 hexadecimal characters')
  }
  return Buffer.from(key, 'hex')
}

const decodeBase64 = (value: string, field: string) => {
  if (!value || !BASE64_PATTERN.test(value)) {
    throw new Error(`Invalid encrypted TOTP ${field}`)
  }
  return Buffer.from(value, 'base64')
}

export const encryptTotpSecret = (secret: string, userId: string): EncryptedTotpSecret => {
  if (!secret || !userId) {
    throw new Error('TOTP secret and user ID are required')
  }

  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(AES_256_GCM, getEncryptionKey(), iv)
  cipher.setAAD(Buffer.from(userId, 'utf8'))
  const ciphertext = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()])

  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
  }
}

export const decryptTotpSecret = (encrypted: EncryptedTotpSecret, userId: string) => {
  if (!userId) {
    throw new Error('User ID is required to decrypt the TOTP secret')
  }

  const iv = decodeBase64(encrypted.iv, 'IV')
  const authTag = decodeBase64(encrypted.authTag, 'authentication tag')
  const ciphertext = decodeBase64(encrypted.ciphertext, 'ciphertext')

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH || ciphertext.length === 0) {
    throw new Error('Invalid encrypted TOTP secret')
  }

  const decipher = createDecipheriv(AES_256_GCM, getEncryptionKey(), iv)
  decipher.setAAD(Buffer.from(userId, 'utf8'))
  decipher.setAuthTag(authTag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}
