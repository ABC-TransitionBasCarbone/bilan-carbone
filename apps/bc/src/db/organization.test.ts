import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { fillOrganizationAssociationIdentifiers } from './organization'

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: { organization: { updateMany: jest.fn() } },
}))
jest.mock('./study', () => ({}))

describe('fillOrganizationAssociationIdentifiers', () => {
  const updateMany = prismaClient.organization.updateMany as jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
    updateMany.mockResolvedValue({ count: 1 })
  })

  it('fills missing identifiers only when existing values match, ignoring RNA case', async () => {
    await expect(
      fillOrganizationAssociationIdentifiers('org', { siren: '123456789', rna: 'W123456789' }),
    ).resolves.toBe(true)

    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: 'org',
        AND: [
          { OR: [{ siren: null }, { siren: '123456789' }] },
          { OR: [{ rna: null }, { rna: { equals: 'W123456789', mode: 'insensitive' } }] },
        ],
      },
      data: { siren: '123456789', rna: 'W123456789' },
    })
  })

  it.each([{ siren: '123456789' }, { rna: 'W123456789' }])(
    'reports a conflicting identifier without updating it: %s',
    async (identifiers) => {
      updateMany.mockResolvedValue({ count: 0 })

      await expect(fillOrganizationAssociationIdentifiers('org', identifiers)).resolves.toBe(false)
    },
  )

  it('does not update unavailable identifiers', async () => {
    await expect(fillOrganizationAssociationIdentifiers('org', {})).resolves.toBe(true)

    expect(updateMany).not.toHaveBeenCalled()
  })
})
