import { updateUserResetTokenForEmail } from '@abc-transitionbascarbone/common/db/db'
import { TIME_IN_MS } from '@abc-transitionbascarbone/common/utils'
import {
  generateResetToken,
  hashResetToken,
  STUDY_INVITATION_ACTIVATION_PURPOSE,
} from '@abc-transitionbascarbone/common/utils/userTokens'
import jwt from 'jsonwebtoken'

type ResetTokenExtraPayload = {
  purpose: typeof STUDY_INVITATION_ACTIVATION_PURPOSE
  accountId: string
}

export const updateUserResetToken = async (email: string, duration: number, extraPayload?: ResetTokenExtraPayload) => {
  const resetToken = generateResetToken()
  const payload = {
    ...extraPayload,
    email,
    resetToken,
    exp: Math.round(Date.now() / TIME_IN_MS) + duration,
  }
  await updateUserResetTokenForEmail(email, hashResetToken(resetToken))
  return jwt.sign(payload, process.env.NEXTAUTH_SECRET as string)
}
