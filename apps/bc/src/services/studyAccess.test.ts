import { getOrgIdByOrgVersionId } from '@/db/organization'
import { getStudyById } from '@/db/study'
import { getStudyParentOrganizationId } from './studyAccess'

jest.mock('@/db/organization', () => ({ getOrgIdByOrgVersionId: jest.fn() }))
jest.mock('@/db/study', () => ({ getStudyById: jest.fn() }))

const mockGetStudyById = getStudyById as jest.Mock

describe('getStudyParentOrganizationId', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGetStudyById.mockResolvedValue({ organizationVersion: { id: 'version-id', parentId: null } })
  })

  it.each([null, ''])('rejects organization ID %s', async (organizationId) => {
    jest.mocked(getOrgIdByOrgVersionId).mockResolvedValue(organizationId)

    await expect(getStudyParentOrganizationId('study-id', 'version-id')).rejects.toThrow(
      'Organization version not found',
    )
  })

  it('returns the organization ID', async () => {
    jest.mocked(getOrgIdByOrgVersionId).mockResolvedValue('organization-id')

    await expect(getStudyParentOrganizationId('study-id', 'version-id')).resolves.toBe('organization-id')
  })
})
