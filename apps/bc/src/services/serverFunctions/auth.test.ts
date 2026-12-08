import {
  activateStudyInvitationAccount,
  getUserByEmailWithSensibleInformations,
  isStudyInvitationActivationTokenValid,
  updateUserPasswordForEmail,
} from '@/db/user'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { hashResetToken } from '@abc-transitionbascarbone/common/utils/userTokens'
import { expect } from '@jest/globals'
import jwt from 'jsonwebtoken'
import { activateStudyInvitation, getResetTokenStatus, reset } from './auth'

jest.mock('@/db/user', () => ({
  activateStudyInvitationAccount: jest.fn(),
  getUserByEmailWithSensibleInformations: jest.fn(),
  isStudyInvitationActivationTokenValid: jest.fn(),
  updateUserPasswordForEmail: jest.fn(),
}))

jest.mock('@/utils/serverResponse', () => ({
  withServerResponse: jest.fn(async (_name, fn) => {
    try {
      const data = await fn()
      return { success: true, data }
    } catch (error) {
      return {
        success: false,
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }),
}))

const mockGetUserByEmailWithSensibleInformations = getUserByEmailWithSensibleInformations as jest.Mock
const mockActivateStudyInvitationAccount = activateStudyInvitationAccount as jest.Mock
const mockIsStudyInvitationActivationTokenValid = isStudyInvitationActivationTokenValid as jest.Mock
const mockUpdateUserPasswordForEmail = updateUserPasswordForEmail as jest.Mock

const email = 'user@example.com'
const resetToken = 'reset-token'
const password = 'Password-1'

const getToken = (payloadResetToken = resetToken) =>
  jwt.sign({ email, resetToken: payloadResetToken }, process.env.NEXTAUTH_SECRET as string)
const getStudyInvitationToken = () =>
  jwt.sign(
    {
      email,
      resetToken,
      accountId: 'invited-account-id',
      purpose: 'study-invitation-activation',
    },
    process.env.NEXTAUTH_SECRET as string,
  )

describe('password reset server functions', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env.NEXTAUTH_SECRET = 'test-secret'
    mockGetUserByEmailWithSensibleInformations.mockResolvedValue({ email, resetToken: hashResetToken(resetToken) })
    mockActivateStudyInvitationAccount.mockResolvedValue(undefined)
    mockIsStudyInvitationActivationTokenValid.mockResolvedValue(true)
    mockUpdateUserPasswordForEmail.mockResolvedValue({ email })
  })

  it('accepts a reset link only when the token reset value still matches the user', async () => {
    await expect(getResetTokenStatus(getToken())).resolves.toBe('password-reset')
    expect(mockGetUserByEmailWithSensibleInformations).toHaveBeenCalledWith(email)
  })

  it('rejects a reset link when another reset token is stored for the user', async () => {
    mockGetUserByEmailWithSensibleInformations.mockResolvedValue({ email, resetToken: hashResetToken('new-token') })

    await expect(getResetTokenStatus(getToken())).resolves.toBe('invalid')
  })

  it('updates the password for the user identified by the reset token without requiring an email input', async () => {
    const result = await reset(password, getToken(), Environment.TILT)

    expect(result).toEqual({ success: true, data: true })
    expect(mockGetUserByEmailWithSensibleInformations).toHaveBeenCalledWith(email)
    expect(mockUpdateUserPasswordForEmail).toHaveBeenCalledWith(email, password, Environment.TILT)
  })

  it('does not update the password when the stored reset token does not match the link token', async () => {
    mockGetUserByEmailWithSensibleInformations.mockResolvedValue({ email, resetToken: hashResetToken('new-token') })

    const result = await reset(password, getToken(), Environment.TILT)

    expect(result).toEqual({ success: false, errorMessage: 'Email or token is invalid' })
    expect(mockUpdateUserPasswordForEmail).not.toHaveBeenCalled()
  })

  it('recognizes a valid study-invitation activation token', async () => {
    await expect(getResetTokenStatus(getStudyInvitationToken())).resolves.toBe('study-invitation-activation')
  })

  it('rejects a study-invitation link after another token replaces the user token', async () => {
    mockIsStudyInvitationActivationTokenValid.mockResolvedValue(false)

    await expect(getResetTokenStatus(getStudyInvitationToken())).resolves.toBe('invalid')
    expect(mockIsStudyInvitationActivationTokenValid).toHaveBeenCalledWith(
      email,
      'invited-account-id',
      hashResetToken(resetToken),
    )
  })

  it('activates the invited account without updating the password', async () => {
    const result = await activateStudyInvitation(getStudyInvitationToken())

    expect(result).toEqual({ success: true, data: undefined })
    expect(mockActivateStudyInvitationAccount).toHaveBeenCalledWith(
      email,
      'invited-account-id',
      hashResetToken(resetToken),
    )
    expect(mockUpdateUserPasswordForEmail).not.toHaveBeenCalled()
  })

  it('does not treat a study-invitation token as a password-reset token', async () => {
    const result = await reset(password, getStudyInvitationToken(), Environment.TILT)

    expect(result).toEqual({ success: false, errorMessage: 'Email or token is invalid' })
    expect(mockUpdateUserPasswordForEmail).not.toHaveBeenCalled()
  })
})
