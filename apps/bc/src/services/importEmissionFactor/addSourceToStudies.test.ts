import { getStudySourceImportVersion } from '@/db/study'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { Environment, Import } from '@abc-transitionbascarbone/common/db/enums'
import { getEnvVar } from '@abc-transitionbascarbone/common/utils/environment'
import { addSourceToStudies } from './import'

jest.mock('@/db/study', () => ({ getStudySourceImportVersion: jest.fn() }))
jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: {
    study: { findMany: jest.fn() },
    studyEmissionFactorVersion: { createMany: jest.fn() },
    environmentDefaultEmissionFactorVersion: { createMany: jest.fn() },
  },
}))
jest.mock('@abc-transitionbascarbone/common/utils/environment', () => ({ getEnvVar: jest.fn() }))

describe('addSourceToStudies', () => {
  const findStudies = prismaClient.study.findMany as jest.Mock
  const createDefaults = prismaClient.environmentDefaultEmissionFactorVersion.createMany as jest.Mock
  const createVersions = prismaClient.studyEmissionFactorVersion.createMany as jest.Mock

  beforeEach(() => {
    jest.resetAllMocks()
    jest.mocked(getEnvVar).mockResolvedValue('AIB')
  })

  it('uses the training default and the latest version outside training for missing sources', async () => {
    findStudies.mockResolvedValue([
      { id: 'course', createdBy: { environment: Environment.COURSE_BC } },
      { id: 'bc', createdBy: { environment: Environment.BC } },
    ])
    jest.mocked(getStudySourceImportVersion).mockImplementation(async (_source, environment) => ({
      id: environment === Environment.COURSE_BC ? 'fixed' : 'latest',
      source: Import.AIB,
    }))

    await addSourceToStudies(Import.AIB, prismaClient)

    expect(findStudies).toHaveBeenCalledWith(
      expect.objectContaining({ where: { emissionFactorVersions: { none: { source: Import.AIB } } } }),
    )
    expect(createVersions).toHaveBeenCalledWith({
      data: [
        { studyId: 'course', source: Import.AIB, importVersionId: 'fixed' },
        { studyId: 'bc', source: Import.AIB, importVersionId: 'latest' },
      ],
      skipDuplicates: true,
    })
    expect(createDefaults).not.toHaveBeenCalled()
  })

  it('skips training studies without a default while retaining other additions', async () => {
    findStudies.mockResolvedValue([
      { id: 'course', createdBy: { environment: Environment.COURSE_TILT } },
      { id: 'bc', createdBy: { environment: Environment.BC } },
    ])
    jest
      .mocked(getStudySourceImportVersion)
      .mockImplementation(async (_source, environment) =>
        environment === Environment.COURSE_TILT ? null : { id: 'latest', source: Import.AIB },
      )

    await addSourceToStudies(Import.AIB, prismaClient)

    expect(createVersions).toHaveBeenCalledWith({
      data: [{ studyId: 'bc', source: Import.AIB, importVersionId: 'latest' }],
      skipDuplicates: true,
    })
  })

  it('initializes a new source only for training environments where it is enabled, even without studies', async () => {
    jest
      .mocked(getEnvVar)
      .mockImplementation(async (_name, environment) => (environment === Environment.COURSE_BC ? 'AIB' : 'ABC'))
    findStudies.mockResolvedValue([])

    await addSourceToStudies(Import.AIB, prismaClient, 'new-version')

    expect(createDefaults).toHaveBeenCalledWith({
      data: [{ environment: Environment.COURSE_BC, source: Import.AIB, importVersionId: 'new-version' }],
      skipDuplicates: true,
    })
    expect(createVersions).not.toHaveBeenCalled()
  })
})
