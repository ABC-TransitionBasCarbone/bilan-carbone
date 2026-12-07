import { updateUserResetTokenForEmail } from '@abc-transitionbascarbone/common/db/db'
import { updateUserResetToken } from '@abc-transitionbascarbone/common/services/serverFunctions/user'
import { DAY } from '@abc-transitionbascarbone/common/utils'
import { STUDY_INVITATION_ACTIVATION_PURPOSE } from '@abc-transitionbascarbone/common/utils/userTokens'

jest.mock('@abc-transitionbascarbone/common/db/db', () => ({
  updateUserResetTokenForEmail: jest.fn(),
}))
jest.mock('server-only', () => ({}))

const mockUpdateUserResetTokenForEmail = updateUserResetTokenForEmail as jest.Mock

describe('updateUserResetToken', () => {
  const originalSecret = process.env.NEXTAUTH_SECRET

  beforeEach(() => {
    jest.clearAllMocks()
    process.env.NEXTAUTH_SECRET = 'test-secret'
  })

  afterAll(() => {
    if (originalSecret === undefined) {
      delete process.env.NEXTAUTH_SECRET
    } else {
      process.env.NEXTAUTH_SECRET = originalSecret
    }
  })

  it('stores study invitation tokens on the User', async () => {
    await updateUserResetToken('user@example.com', DAY, {
      accountId: 'first-account-id',
      purpose: STUDY_INVITATION_ACTIVATION_PURPOSE,
    })
    await updateUserResetToken('user@example.com', DAY, {
      accountId: 'second-account-id',
      purpose: STUDY_INVITATION_ACTIVATION_PURPOSE,
    })

    expect(mockUpdateUserResetTokenForEmail).toHaveBeenNthCalledWith(1, 'user@example.com', expect.any(String))
    expect(mockUpdateUserResetTokenForEmail).toHaveBeenNthCalledWith(2, 'user@example.com', expect.any(String))
  })

  it('keeps password reset tokens stored against the user email', async () => {
    await updateUserResetToken('user@example.com', DAY)

    expect(mockUpdateUserResetTokenForEmail).toHaveBeenCalledWith('user@example.com', expect.any(String))
  })
})
