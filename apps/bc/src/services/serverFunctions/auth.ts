'use server'

import {
  activateStudyInvitationAccount,
  getUserByEmailWithSensibleInformations,
  isStudyInvitationActivationTokenValid,
  updateUserPasswordForEmail,
} from '@/db/user'
import { withServerResponse } from '@/utils/serverResponse'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { computePasswordValidation } from '@abc-transitionbascarbone/common/utils/auth'
import { hashResetToken, STUDY_INVITATION_ACTIVATION_PURPOSE } from '@abc-transitionbascarbone/common/utils/userTokens'
import jwt from 'jsonwebtoken'

const getStudyInvitationActivationPayload = (token: string) => {
  try {
    const payload = jwt.verify(token, process.env.NEXTAUTH_SECRET as string)
    if (typeof payload === 'string' || payload.purpose !== STUDY_INVITATION_ACTIVATION_PURPOSE) {
      return null
    }

    const { email, resetToken, accountId } = payload
    if (typeof email !== 'string' || typeof resetToken !== 'string' || typeof accountId !== 'string') {
      return null
    }

    return { email, resetToken, accountId }
  } catch {
    return null
  }
}

export const getTokenAction = async (token: string): Promise<'invalid' | 'password-reset' | 'account-activation'> => {
  try {
    const studyInvitationPayload = getStudyInvitationActivationPayload(token)
    if (studyInvitationPayload) {
      const isValid = await isStudyInvitationActivationTokenValid(
        studyInvitationPayload.email,
        studyInvitationPayload.accountId,
        hashResetToken(studyInvitationPayload.resetToken),
      )
      return isValid ? 'account-activation' : 'invalid'
    }

    const tokenValues = jwt.verify(token, process.env.NEXTAUTH_SECRET as string) as {
      email: string
      resetToken: string
    }

    const user = await getUserByEmailWithSensibleInformations(tokenValues.email)
    return user?.resetToken === hashResetToken(tokenValues.resetToken) ? 'password-reset' : 'invalid'
  } catch {
    return 'invalid'
  }
}

export const completeResetOrActivation = async (
  password: string | undefined,
  token: string,
  userEnv: Environment | undefined,
) =>
  withServerResponse('completeResetOrActivation', async () => {
    const env = userEnv || Environment.BC
    const studyInvitationPayload = getStudyInvitationActivationPayload(token)

    if (studyInvitationPayload) {
      if (password !== undefined) {
        throw new Error('Email or token is invalid')
      }

      await activateStudyInvitationAccount(
        studyInvitationPayload.email,
        studyInvitationPayload.accountId,
        hashResetToken(studyInvitationPayload.resetToken),
      )
      return true
    }

    const tokenValues = jwt.verify(token, process.env.NEXTAUTH_SECRET as string) as {
      email: string
      resetToken: string
      purpose?: string
    }

    if (tokenValues.purpose !== STUDY_INVITATION_ACTIVATION_PURPOSE && password !== undefined) {
      const user = await getUserByEmailWithSensibleInformations(tokenValues.email)
      if (user && user.resetToken && user.resetToken === hashResetToken(tokenValues.resetToken)) {
        const passwordValidation = computePasswordValidation(password)
        if (Object.values(passwordValidation).every((value) => value)) {
          await updateUserPasswordForEmail(user.email, password, env)
          return true
        }
      }
    }

    throw new Error('Email or token is invalid')
  })
