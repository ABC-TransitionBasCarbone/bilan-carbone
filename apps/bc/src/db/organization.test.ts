import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { getOrganizationIdFromOrganizationVersionId } from './organization'

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: { organizationVersion: { findUnique: jest.fn() } },
}))
jest.mock('./study', () => ({ deleteStudy: jest.fn() }))

const mockFindUnique = prismaClient.organizationVersion.findUnique as jest.Mock

describe('getOrganizationIdFromOrganizationVersionId', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('returns the organization ID for an existing version', async () => {
    mockFindUnique.mockResolvedValue({ organizationId: 'organization-id' })

    await expect(getOrganizationIdFromOrganizationVersionId('version-id')).resolves.toBe('organization-id')
    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { id: 'version-id' },
      select: { organizationId: true },
    })
  })

  it('returns null for a missing version', async () => {
    mockFindUnique.mockResolvedValue(null)

    await expect(getOrganizationIdFromOrganizationVersionId('missing')).resolves.toBeNull()
  })

  it.each([null, ''])('returns null without querying for an absent version ID: %s', async (id) => {
    await expect(getOrganizationIdFromOrganizationVersionId(id)).resolves.toBeNull()
    expect(mockFindUnique).not.toHaveBeenCalled()
  })
})
