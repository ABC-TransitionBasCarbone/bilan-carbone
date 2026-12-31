import { getAccountById } from '@/db/account'
import { getUserByEmailWithSensibleInformations } from '@/db/user'
import { verifyMfaLogin } from '@/services/mfa/login'
import { getMockedAccount, getMockedDbActualizedAuth, getMockedDbUser } from '@/tests/utils/models/user'
import { UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import bcrypt from 'bcryptjs'
import { getServerSession } from 'next-auth'
import { authOptions, dbActualizedAuth } from './auth'

jest.mock('@/db/account', () => ({ getAccountById: jest.fn(), getAccountsFromUser: jest.fn() }))
jest.mock('@/db/user', () => ({ getUserByEmailWithSensibleInformations: jest.fn() }))
jest.mock('next-auth', () => ({ getServerSession: jest.fn() }))
jest.mock('@/services/mfa/login', () => ({ verifyMfaLogin: jest.fn() }))
jest.mock('bcryptjs', () => ({ compare: jest.fn() }))
jest.mock('next-auth/providers/credentials', () => ({
  __esModule: true,
  default: jest.fn((options) => ({ ...options, type: 'credentials' })),
}))

const mockGetAccountById = getAccountById as jest.Mock
const mockGetServerSession = getServerSession as jest.Mock
const mockCompare = bcrypt.compare as jest.Mock
const mockGetUser = getUserByEmailWithSensibleInformations as jest.Mock

describe('dbActualizedAuth', () => {
  const session = getMockedDbActualizedAuth(undefined, { organizationId: 'stale-organization' })
  const account = {
    ...getMockedAccount(),
    organizationVersion: { organizationId: 'current-organization' },
    user: { level: session.user.level },
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockGetServerSession.mockResolvedValue(session)
    mockGetAccountById.mockResolvedValue(account)
  })

  const authorize = (credentials: Record<string, string>) => {
    const provider = authOptions.providers[0]
    if (provider.type !== 'credentials') {
      throw new Error('Expected credentials provider')
    }
    return provider.authorize(credentials, { headers: {}, query: {}, body: {}, method: 'POST' })
  }

  describe('MFA sign-in ordering', () => {
    const user = getMockedDbUser({ password: 'password-hash' })
    const account = { ...getMockedAccount(), user }
    const credentials = { email: user.email, password: 'password', totp: '123456' }

    beforeEach(() => {
      jest.resetAllMocks()
      mockCompare.mockResolvedValue(true)
      mockGetUser.mockResolvedValue({
        ...user,
        accounts: [account],
      })
      mockGetAccountById.mockResolvedValue(account)
    })

    it('does not check MFA before validating the password', async () => {
      mockCompare.mockResolvedValue(false)
      await expect(authorize(credentials)).resolves.toBeNull()
      expect(verifyMfaLogin).not.toHaveBeenCalled()
    })

    it('requests a code when MFA is required', async () => {
      jest.mocked(verifyMfaLogin).mockRejectedValueOnce(new Error('MFA_REQUIRED'))
      await expect(authorize(credentials)).rejects.toThrow('MFA_REQUIRED')
      expect(mockGetAccountById).not.toHaveBeenCalled()
    })

    it.each(['MFA_INVALID_CODE', 'MFA_TOO_MANY_ATTEMPTS', 'Database unavailable'])(
      'hides MFA verification failure %s and does not build a session',
      async (error) => {
        const log = jest.spyOn(console, 'error').mockImplementation(() => {})
        jest.mocked(verifyMfaLogin).mockRejectedValueOnce(new Error(error))
        await expect(authorize(credentials)).rejects.toThrow('MFA_ERROR')
        expect(log).toHaveBeenCalledWith('MFA login verification failed', { userId: user.id, error: expect.any(Error) })
        expect(mockGetAccountById).not.toHaveBeenCalled()
        log.mockRestore()
      },
    )

    it('only returns a complete session after MFA verification succeeds', async () => {
      await expect(authorize(credentials)).resolves.toMatchObject({ userId: user.id, accountId: account.id })
      expect(verifyMfaLogin).toHaveBeenCalledWith(user.id, credentials.totp)
    })

    it('requires MFA before allowing account selection', async () => {
      mockGetUser.mockResolvedValue({
        ...user,
        accounts: [account, { ...account, id: 'second-account' }],
      })
      jest.mocked(verifyMfaLogin).mockRejectedValueOnce(new Error('MFA_REQUIRED'))
      await expect(authorize(credentials)).rejects.toThrow('MFA_REQUIRED')
      await expect(authorize(credentials)).resolves.toMatchObject({ userId: user.id, needsAccountSelection: true })
    })
  })

  it('refreshes a stale organization ID from the active account', async () => {
    await expect(dbActualizedAuth()).resolves.toMatchObject({
      user: { organizationId: 'current-organization' },
    })
    expect(mockGetAccountById).toHaveBeenCalledWith(session.user.accountId)
  })

  it('clears the organization ID when the account has no organization version', async () => {
    mockGetAccountById.mockResolvedValue({ ...account, organizationVersion: null })

    await expect(dbActualizedAuth()).resolves.toMatchObject({ user: { organizationId: null } })
  })

  it('rejects an inactive account', async () => {
    mockGetAccountById.mockResolvedValue({ ...account, status: UserStatus.SUSPENDED })

    await expect(dbActualizedAuth()).resolves.toBeNull()
  })
})
