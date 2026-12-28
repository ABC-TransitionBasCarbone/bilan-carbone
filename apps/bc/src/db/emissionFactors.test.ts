import { getMockedDbActualizedAuth } from '@/tests/utils/models/user'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { Unit } from '@abc-transitionbascarbone/common/db/enums'
import { updateEmissionFactor } from './emissionFactors'
import { getOrgIdByOrgVersionId } from './organization'

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({ prismaClient: { $transaction: jest.fn() } }))
jest.mock('./organization', () => ({ getOrgIdByOrgVersionId: jest.fn() }))
jest.mock('@/services/importEmissionFactor/import', () => ({ getSourcesForEnv: jest.fn() }))

const mockTransaction = prismaClient.$transaction as jest.Mock
const session = getMockedDbActualizedAuth()
const command = {
  id: 'factor-id',
  name: 'Manual factor',
  unit: Unit.KG,
  isMonetary: false,
  source: 'Manual source',
  totalCo2: 1,
  reliability: 1,
  technicalRepresentativeness: 1,
  geographicRepresentativeness: 1,
  temporalRepresentativeness: 1,
  completeness: 1,
  parts: [],
  subPosts: {},
  base: null,
}

describe('updateEmissionFactor', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it.each([null, ''])('rejects organization ID %s before starting a transaction', async (organizationId) => {
    jest.mocked(getOrgIdByOrgVersionId).mockResolvedValue(organizationId)

    await expect(updateEmissionFactor(session, 'fr', command)).rejects.toThrow(
      'Organization not found for emission factor factor-id',
    )
    expect(prismaClient.$transaction).not.toHaveBeenCalled()
  })

  it('connects the factor to its organization', async () => {
    jest.mocked(getOrgIdByOrgVersionId).mockResolvedValue('organization-id')
    const transaction = {
      emissionFactor: { update: jest.fn() },
      emissionFactorMetaData: { upsert: jest.fn() },
      emissionFactorPart: { findMany: jest.fn().mockResolvedValue([]), deleteMany: jest.fn() },
      emissionFactorPartMetaData: { deleteMany: jest.fn() },
    }
    mockTransaction.mockImplementation((callback) => callback(transaction))

    await updateEmissionFactor(session, 'fr', command)

    expect(transaction.emissionFactor.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'factor-id' },
        data: expect.objectContaining({ organization: { connect: { id: 'organization-id' } } }),
      }),
    )
  })
})
