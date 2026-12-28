import { getAccountById, getAccountsFromUser } from '@/db/account'
import { getMockedAccount, getMockedDbActualizedAuth } from '@/tests/utils/models/user'
import { Environment, Role, UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import { getServerSession } from 'next-auth'
import { auth, authOptions, dbActualizedAuth, getAccountSelectionSession } from './auth'

jest.mock('@/db/account', () => ({ getAccountById: jest.fn(), getAccountsFromUser: jest.fn() }))
jest.mock('@/db/user', () => ({ getUserByEmailWithSensibleInformations: jest.fn() }))
jest.mock('next-auth', () => ({ getServerSession: jest.fn() }))
jest.mock('next-auth/providers/credentials', () => ({
  __esModule: true,
  default: (options: object) => ({ id: 'credentials', type: 'credentials', ...options }),
}))

const mockGetAccountById = getAccountById as jest.Mock
const mockGetAccountsFromUser = getAccountsFromUser as jest.Mock
const mockGetServerSession = getServerSession as jest.Mock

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

  it('refreshes the environment from the selected account', async () => {
    mockGetAccountById.mockResolvedValue({ ...account, environment: Environment.TILT })

    await expect(dbActualizedAuth()).resolves.toMatchObject({ user: { environment: Environment.TILT } })
  })

  it('rejects an inactive account', async () => {
    mockGetAccountById.mockResolvedValue({ ...account, status: UserStatus.SUSPENDED })

    await expect(dbActualizedAuth()).resolves.toBeNull()
  })

  it('rejects an account belonging to another user', async () => {
    mockGetAccountById.mockResolvedValue({ ...account, userId: 'another-user' })

    await expect(dbActualizedAuth()).resolves.toBeNull()
  })

  it('rejects a session awaiting account selection', async () => {
    mockGetServerSession.mockResolvedValue({
      ...session,
      user: { ...session.user, accountId: '', needsAccountSelection: true },
    })

    await expect(dbActualizedAuth()).resolves.toBeNull()
  })
})

describe('auth', () => {
  const session = getMockedDbActualizedAuth(undefined, { role: Role.ADMIN })
  const account = {
    ...getMockedAccount(),
    role: Role.DEFAULT,
    organizationVersion: { organizationId: 'current-organization' },
    organizationVersionId: 'current-version',
    user: { level: session.user.level },
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockGetServerSession.mockResolvedValue(session)
    mockGetAccountsFromUser.mockResolvedValue([account])
    mockGetAccountById.mockResolvedValue(account)
  })

  it('refreshes the selected account after a role downgrade', async () => {
    await expect(auth()).resolves.toMatchObject({
      user: {
        role: Role.DEFAULT,
        organizationVersionId: 'current-version',
        organizationId: 'current-organization',
      },
    })
  })

  it('allows the selected active account even if another account is suspended', async () => {
    mockGetAccountsFromUser.mockResolvedValue([
      { ...account, id: 'other-account', status: UserStatus.SUSPENDED },
      account,
    ])

    await expect(auth()).resolves.toMatchObject({ user: { accountId: account.id, role: Role.DEFAULT } })
  })

  it('rejects the selected account when it is inactive or no longer belongs to the user', async () => {
    mockGetAccountsFromUser.mockResolvedValue([{ ...account, status: UserStatus.SUSPENDED }])
    await expect(auth()).resolves.toBeNull()

    mockGetAccountsFromUser.mockResolvedValue([{ ...account, id: 'other-account' }])
    await expect(auth()).resolves.toBeNull()
  })

  it('rejects an account that changed ownership between database reads', async () => {
    mockGetAccountById.mockResolvedValue({ ...account, userId: 'another-user' })

    await expect(auth()).resolves.toBeNull()
  })

  it('does not authorize a session awaiting account selection', async () => {
    mockGetServerSession.mockResolvedValue({
      ...session,
      user: { ...session.user, accountId: '', needsAccountSelection: true },
    })

    await expect(auth()).resolves.toBeNull()
  })
})

describe('getAccountSelectionSession', () => {
  const session = getMockedDbActualizedAuth(undefined, { accountId: '', needsAccountSelection: true })

  beforeEach(() => {
    jest.clearAllMocks()
    mockGetServerSession.mockResolvedValue(session)
  })

  it('allows selection when the user has an active account', async () => {
    mockGetAccountsFromUser.mockResolvedValue([getMockedAccount()])

    await expect(getAccountSelectionSession()).resolves.toEqual(session)
  })

  it('rejects selection when no account remains active', async () => {
    mockGetAccountsFromUser.mockResolvedValue([getMockedAccount({ status: UserStatus.SUSPENDED })])

    await expect(getAccountSelectionSession()).resolves.toBeNull()
  })
})

describe('account selection', () => {
  const session = getMockedDbActualizedAuth(undefined, { accountId: '', needsAccountSelection: true })
  const account = {
    ...getMockedAccount(),
    organizationVersion: { organizationId: 'current-organization' },
    user: {
      id: session.user.userId,
      email: session.user.email,
      firstName: session.user.firstName,
      lastName: session.user.lastName,
      level: session.user.level,
    },
  }
  const provider = authOptions.providers.find((item) => item.type === 'credentials')
  if (!provider || provider.type !== 'credentials') {
    throw new Error('Credentials provider not found')
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockGetServerSession.mockResolvedValue(session)
    mockGetAccountsFromUser.mockResolvedValue([account])
    mockGetAccountById.mockResolvedValue(account)
  })

  it('creates a session for an active account owned by the user', async () => {
    await expect(provider.authorize({ accountId: account.id }, {})).resolves.toMatchObject({
      userId: session.user.userId,
      accountId: account.id,
      role: account.role,
      needsAccountSelection: false,
    })
  })

  it('rejects selecting an account not owned by the user', async () => {
    await expect(provider.authorize({ accountId: 'another-account' }, {})).rejects.toThrow()
    expect(mockGetAccountById).not.toHaveBeenCalled()
  })

  it('rejects an account that changed ownership during selection', async () => {
    mockGetAccountById.mockResolvedValue({ ...account, userId: 'another-user' })

    await expect(provider.authorize({ accountId: account.id }, {})).rejects.toThrow()
  })
})
