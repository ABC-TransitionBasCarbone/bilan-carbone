import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import {
  createOrganizationWithVersion,
  fillOrganizationAssociationIdentifiers,
  getRawOrganizationsBySiret,
  updateOrganization,
} from './organization'

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: {
    $transaction: jest.fn(),
    organization: { findMany: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
    organizationVersion: { create: jest.fn(), findUnique: jest.fn() },
    site: { deleteMany: jest.fn() },
  },
}))
jest.mock('./study', () => ({}))

describe('createOrganizationWithVersion', () => {
  it('creates the organization and version together with the most precise available identifier', async () => {
    const create = prismaClient.organizationVersion.create as jest.Mock
    create.mockResolvedValue({ id: 'version' })

    await expect(
      createOrganizationWithVersion(
        { name: 'Association', siret: '12345678900012' },
        { environment: Environment.TILT },
      ),
    ).resolves.toEqual({ id: 'version' })
    expect(create).toHaveBeenCalledWith({
      data: {
        environment: Environment.TILT,
        organization: { create: { name: 'Association', siret: '12345678900012', wordpressId: '12345678900012' } },
        isCR: false,
        activatedLicence: [],
      },
    })
  })
})

describe('getRawOrganizationsBySiret', () => {
  it('only matches an exact SIRET or wordpressId', async () => {
    await getRawOrganizationsBySiret('12345678900012')

    expect(prismaClient.organization.findMany).toHaveBeenCalledWith({
      where: { OR: [{ siret: '12345678900012' }, { wordpressId: '12345678900012' }] },
      take: 2,
    })
  })
})

describe('updateOrganization', () => {
  it('fills only an empty wordpressId when a SIRET is added', async () => {
    const findUnique = prismaClient.organizationVersion.findUnique as jest.Mock
    findUnique.mockResolvedValue({ organizationId: 'org' })
    await updateOrganization({ organizationVersionId: 'version', name: 'Association', siret: '123', sites: [] }, 1)

    expect(prismaClient.organization.updateMany).toHaveBeenCalledWith({
      where: { id: 'org', OR: [{ wordpressId: null }, { wordpressId: '' }] },
      data: { wordpressId: '123' },
    })
  })
})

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
