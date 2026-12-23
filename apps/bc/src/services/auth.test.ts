import { getAccountById } from '@/db/account'
import { getMockedAccount, getMockedDbActualizedAuth } from '@/tests/utils/models/user'
import { UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import { getServerSession } from 'next-auth'
import { dbActualizedAuth } from './auth'

jest.mock('@/db/account', () => ({ getAccountById: jest.fn(), getAccountsFromUser: jest.fn() }))
jest.mock('@/db/user', () => ({ getUserByEmailWithSensibleInformations: jest.fn() }))
jest.mock('next-auth', () => ({ getServerSession: jest.fn() }))

const mockGetAccountById = getAccountById as jest.Mock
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

  it('rejects an inactive account', async () => {
    mockGetAccountById.mockResolvedValue({ ...account, status: UserStatus.SUSPENDED })

    await expect(dbActualizedAuth()).resolves.toBeNull()
  })
})
