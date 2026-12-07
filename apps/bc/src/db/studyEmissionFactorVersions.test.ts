import { isSourceForEnv } from '@/services/importEmissionFactor/import'
import { getMockedStudyCreateInput } from '@/tests/utils/models/study'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { Environment, Export, Import } from '@abc-transitionbascarbone/common/db/enums'
import { createStudy, getStudyCreationEmissionFactorVersions } from './study'

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: {
    study: { create: jest.fn() },
    studyEmissionFactorVersion: { createMany: jest.fn() },
    emissionFactorImportVersion: { findMany: jest.fn() },
  },
}))
jest.mock('@/services/permissions/study', () => ({}))
jest.mock('@/services/importEmissionFactor/import', () => ({ isSourceForEnv: jest.fn() }))
jest.mock('@/db/account', () => ({}))
jest.mock('@/utils/study', () => ({}))

describe('study creation emission factor versions', () => {
  const findMany = prismaClient.emissionFactorImportVersion.findMany as jest.Mock

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it.each([
    [Environment.BC, [Import.BaseEmpreinte, Import.Manual, Import.CUT], [Import.BaseEmpreinte]],
    [Environment.COURSE_TILT, [Import.ABC, Import.Legifrance], [Import.ABC, Import.Legifrance]],
  ])('loads only the selectable sources configured for %s', async (environment, configuredSources, expectedSources) => {
    jest.mocked(isSourceForEnv).mockResolvedValue(configuredSources)
    findMany.mockResolvedValue([{ id: 'old-version', source: expectedSources[0], name: 'Old' }])

    expect(await getStudyCreationEmissionFactorVersions(environment)).toEqual([
      { id: 'old-version', source: expectedSources[0], name: 'Old' },
    ])
    expect(isSourceForEnv).toHaveBeenCalledWith(environment)
    expect(findMany).toHaveBeenCalledWith({
      select: { id: true, source: true, name: true },
      where: { source: { in: expectedSources } },
      orderBy: { createdAt: 'desc' },
    })
  })

  describe('createStudy emission factor versions', () => {
    const create = prismaClient.study.create as jest.Mock
    const createMany = prismaClient.studyEmissionFactorVersion.createMany as jest.Mock
    const findMany = prismaClient.emissionFactorImportVersion.findMany as jest.Mock
    const study = getMockedStudyCreateInput({})

    beforeEach(() => {
      jest.clearAllMocks()
      create.mockResolvedValue({ id: 'study-id', exports: { types: [] }, sites: [], simplified: false })
    })

    it('saves selected older versions without looking up the latest versions', async () => {
      const selectedVersions = [
        { source: Import.BaseEmpreinte, importVersionId: 'old-base-version' },
        { source: Import.ABC, importVersionId: 'old-abc-version' },
      ]

      await createStudy(study, Environment.BC, true, undefined, selectedVersions)

      expect(findMany).not.toHaveBeenCalled()
      expect(createMany).toHaveBeenCalledWith({
        data: [
          { studyId: 'study-id', source: Import.BaseEmpreinte, importVersionId: 'old-base-version' },
          { studyId: 'study-id', source: Import.ABC, importVersionId: 'old-abc-version' },
        ],
      })
    })

    it.each([false, true])('uses latest versions by default with GHGP enabled: %s', async (hasGHGP) => {
      create.mockResolvedValue({
        id: 'study-id',
        exports: { types: hasGHGP ? [Export.GHGP] : [] },
        sites: [],
        simplified: false,
      })
      findMany.mockResolvedValue([{ id: 'latest-version', source: Import.BaseEmpreinte }])

      await createStudy(study, Environment.BC)

      expect(findMany).toHaveBeenCalledWith({
        select: { id: true, source: true },
        where: {
          source: {
            in: Object.values(Import).filter(
              (source) => source !== Import.Manual && source !== Import.CUT && (source !== Import.AIB || hasGHGP),
            ),
          },
        },
        orderBy: { createdAt: 'desc' },
        distinct: ['source'],
      })
      expect(createMany).toHaveBeenCalledWith({
        data: [{ studyId: 'study-id', source: Import.BaseEmpreinte, importVersionId: 'latest-version' }],
      })
    })
  })

  it('rejects a missing source configuration instead of creating a study without versions', async () => {
    jest.mocked(isSourceForEnv).mockResolvedValue([])

    await expect(getStudyCreationEmissionFactorVersions(Environment.BC)).rejects.toThrow(
      'No emission factor import sources configured for BC',
    )
    expect(findMany).not.toHaveBeenCalled()
  })
})
