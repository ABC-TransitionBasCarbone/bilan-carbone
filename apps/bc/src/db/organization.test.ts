import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { getOrgIdByOrgVersionId, onboardOrganizationVersion, updateOrganization } from './organization'

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: {
    organizationVersion: { findUnique: jest.fn() },
    account: { findUnique: jest.fn(), update: jest.fn() },
    user: { findUnique: jest.fn() },
    organization: { update: jest.fn() },
    site: { deleteMany: jest.fn() },
    $transaction: jest.fn(),
  },
}))
jest.mock('./study', () => ({ deleteStudy: jest.fn() }))

const mockFindUnique = prismaClient.organizationVersion.findUnique as jest.Mock
const mockFindAccount = prismaClient.account.findUnique as jest.Mock
const mockFindUser = prismaClient.user.findUnique as jest.Mock

describe('getOrgIdByOrgVersionId', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('returns the organization ID for an existing version', async () => {
    mockFindUnique.mockResolvedValue({ organizationId: 'organization-id' })

    await expect(getOrgIdByOrgVersionId('version-id')).resolves.toBe('organization-id')
    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { id: 'version-id' },
      select: { organizationId: true },
    })
  })

  it('returns null for a missing version', async () => {
    mockFindUnique.mockResolvedValue(null)

    await expect(getOrgIdByOrgVersionId('missing')).resolves.toBeNull()
  })

  it.each([null, ''])('returns null without querying for an absent version ID: %s', async (id) => {
    await expect(getOrgIdByOrgVersionId(id)).resolves.toBeNull()
    expect(mockFindUnique).not.toHaveBeenCalled()
  })
})

describe('organization mutations', () => {
  const command = { organizationVersionId: 'version-id', name: 'Organization', sites: [] }
  const onboarding = {
    organizationVersionId: 'version-id',
    companyName: 'Organization',
    firstName: 'First',
    lastName: 'Last',
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockFindAccount.mockResolvedValue({ userId: 'user-id' })
    mockFindUser.mockResolvedValue({ id: 'user-id' })
  })

  it.each([null, ''])('does not mutate an organization with ID %s', async (organizationId) => {
    mockFindUnique.mockResolvedValue(organizationId === null ? null : { organizationId })

    await expect(updateOrganization(command, 1)).rejects.toThrow('organization not found')
    await expect(onboardOrganizationVersion('account-id', onboarding, prismaClient)).rejects.toThrow(
      'organization not found',
    )

    expect(prismaClient.$transaction).not.toHaveBeenCalled()
    expect(prismaClient.organization.update).not.toHaveBeenCalled()
    expect(prismaClient.account.update).not.toHaveBeenCalled()
  })

  it('updates and onboards an existing organization', async () => {
    mockFindUnique.mockResolvedValue({ organizationId: 'organization-id' })

    await updateOrganization(command, 1)
    await onboardOrganizationVersion('account-id', onboarding, prismaClient)

    expect(prismaClient.$transaction).toHaveBeenCalled()
    expect(prismaClient.organization.update).toHaveBeenCalledWith({
      where: { id: 'organization-id' },
      data: { name: 'Organization' },
    })
    expect(prismaClient.account.update).toHaveBeenCalled()
  })
})
