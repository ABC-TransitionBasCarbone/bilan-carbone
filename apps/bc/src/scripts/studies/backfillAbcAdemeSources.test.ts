import { getSourceLatestImportVersionId } from '@/db/study'
import { addSourceToStudies, getSourcesForEnv } from '@/services/importEmissionFactor/import'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { Environment, Import } from '@abc-transitionbascarbone/common/db/enums'
import { backfillSources } from './backfillAbcAdemeSources'

jest.mock('@/db/study', () => ({ getSourceLatestImportVersionId: jest.fn() }))
jest.mock('@/services/importEmissionFactor/import', () => ({
  addSourceToStudies: jest.fn(),
  getSourcesForEnv: jest.fn(),
}))
jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: { $transaction: jest.fn() },
}))

describe('backfillAbcAdemeSources', () => {
  const transaction = {}
  const runTransaction = prismaClient.$transaction as jest.Mock

  beforeEach(() => {
    jest.resetAllMocks()
    jest.mocked(getSourcesForEnv).mockResolvedValue([Import.ABC, Import.ADEME])
    jest.mocked(getSourceLatestImportVersionId).mockImplementation(async (source) => ({ id: source, source }))
    runTransaction.mockImplementation(async (callback) => callback(transaction))
  })

  it('adds both sources in a transaction', async () => {
    await backfillSources()

    expect(getSourcesForEnv).toHaveBeenCalledWith(Environment.BC)
    expect(addSourceToStudies).toHaveBeenCalledTimes(2)
    expect(addSourceToStudies).toHaveBeenNthCalledWith(1, Import.ABC, transaction)
    expect(addSourceToStudies).toHaveBeenNthCalledWith(2, Import.ADEME, transaction)
  })

  it('rejects missing BC configuration before writing', async () => {
    jest.mocked(getSourcesForEnv).mockResolvedValue([Import.ABC])

    await expect(backfillSources()).rejects.toThrow('Sources not configured for BC: ADEME')
    expect(runTransaction).not.toHaveBeenCalled()
  })

  it('fails when an import version is missing', async () => {
    jest.mocked(getSourceLatestImportVersionId).mockResolvedValue(null)

    await expect(backfillSources()).rejects.toThrow('No import version found for ABC')
    expect(addSourceToStudies).not.toHaveBeenCalled()
  })
})
