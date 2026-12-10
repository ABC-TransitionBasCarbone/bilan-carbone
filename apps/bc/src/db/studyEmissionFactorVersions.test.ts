import { getSourcesForEnv } from '@/services/importEmissionFactor/import'
import { getMockedStudyCreateInput } from '@/tests/utils/models/study'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { Environment, Export, Import } from '@abc-transitionbascarbone/common/db/enums'
import {
  addSourceToStudy,
  createStudy,
  getDefaultStudyEmissionFactorVersions,
  getStudyCreationEmissionFactorVersions,
} from './study'

jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: {
    study: { create: jest.fn(), findFirst: jest.fn() },
    studyEmissionFactorVersion: { createMany: jest.fn() },
    emissionFactorImportVersion: { findFirst: jest.fn(), findMany: jest.fn() },
    environmentDefaultEmissionFactorVersion: { findFirst: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
  },
}))
jest.mock('@/services/permissions/study', () => ({}))
jest.mock('@/services/importEmissionFactor/import', () => ({ getSourcesForEnv: jest.fn() }))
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
    jest.mocked(getSourcesForEnv).mockResolvedValue(configuredSources)
    findMany.mockResolvedValue([{ id: 'old-version', source: expectedSources[0], name: 'Old' }])

    expect(await getStudyCreationEmissionFactorVersions(environment)).toEqual([
      { id: 'old-version', source: expectedSources[0], name: 'Old' },
    ])
    expect(getSourcesForEnv).toHaveBeenCalledWith(environment)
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

    it.each([false, true])('keeps inherited versions alongside new sources (selected: %s)', async (selected) => {
      const defaults = [
        { source: Import.BaseEmpreinte, importVersionId: 'new-base' },
        { source: Import.ABC, importVersionId: 'new-abc' },
      ]
      const inherited = [
        { source: Import.BaseEmpreinte, importVersionId: 'old-base' },
        { source: Import.Legifrance, importVersionId: 'old-legifrance' },
      ]
      findMany.mockResolvedValue(defaults.map(({ source, importVersionId }) => ({ source, id: importVersionId })))

      await createStudy(study, Environment.BC, true, undefined, selected ? defaults : undefined, inherited)

      expect(createMany).toHaveBeenCalledWith({
        data: [
          { studyId: 'study-id', source: Import.BaseEmpreinte, importVersionId: 'old-base' },
          { studyId: 'study-id', source: Import.Legifrance, importVersionId: 'old-legifrance' },
          { studyId: 'study-id', source: Import.ABC, importVersionId: 'new-abc' },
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
    jest.mocked(getSourcesForEnv).mockResolvedValue([])

    await expect(getStudyCreationEmissionFactorVersions(Environment.BC)).rejects.toThrow(
      'No emission factor import sources configured for BC',
    )
    expect(findMany).not.toHaveBeenCalled()
  })

  describe('course default emission factor versions', () => {
    const findDefaults = prismaClient.environmentDefaultEmissionFactorVersion.findMany as jest.Mock
    const baseVersion = {
      source: Import.BaseEmpreinte,
      importVersionId: 'fixed-base',
      importVersion: { source: Import.BaseEmpreinte },
    }

    beforeEach(() => {
      jest.mocked(getSourcesForEnv).mockResolvedValue([Import.BaseEmpreinte, Import.AIB, Import.Manual])
      findMany.mockResolvedValue([
        { id: 'new-base', source: Import.BaseEmpreinte, name: 'Latest' },
        { id: 'aib', source: Import.AIB, name: 'AIB' },
      ])
    })

    it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
      'uses configured defaults instead of the latest versions in %s',
      async (environment) => {
        findDefaults.mockResolvedValue([baseVersion])

        expect(await getDefaultStudyEmissionFactorVersions(environment, false)).toEqual([
          { source: Import.BaseEmpreinte, importVersionId: 'fixed-base' },
        ])
        expect(findDefaults).toHaveBeenCalledWith(
          expect.objectContaining({ where: { environment, source: { in: [Import.BaseEmpreinte] } } }),
        )
      },
    )

    it('includes the AIB default when GHGP is selected', async () => {
      findDefaults.mockResolvedValue([
        baseVersion,
        { source: Import.AIB, importVersionId: 'fixed-aib', importVersion: { source: Import.AIB } },
      ])

      expect(await getDefaultStudyEmissionFactorVersions(Environment.COURSE_BC, true)).toEqual([
        { source: Import.BaseEmpreinte, importVersionId: 'fixed-base' },
        { source: Import.AIB, importVersionId: 'fixed-aib' },
      ])
    })

    it('uses the latest AIB version when no default is configured', async () => {
      findDefaults.mockResolvedValue([baseVersion])

      expect(await getDefaultStudyEmissionFactorVersions(Environment.COURSE_BC, true)).toEqual([
        { source: Import.BaseEmpreinte, importVersionId: 'fixed-base' },
        { source: Import.AIB, importVersionId: 'aib' },
      ])
    })

    it('preserves inherited versions and adds defaults only for new sources', async () => {
      findDefaults.mockResolvedValue([
        { source: Import.AIB, importVersionId: 'fixed-aib', importVersion: { source: Import.AIB } },
      ])

      expect(
        await getDefaultStudyEmissionFactorVersions(Environment.COURSE_BC, true, undefined, [
          { source: Import.BaseEmpreinte, importVersionId: 'old-base' },
        ]),
      ).toEqual([
        { source: Import.BaseEmpreinte, importVersionId: 'old-base' },
        { source: Import.AIB, importVersionId: 'fixed-aib' },
      ])
      expect(findDefaults).toHaveBeenCalledWith(
        expect.objectContaining({ where: { environment: Environment.COURSE_BC, source: { in: [Import.AIB] } } }),
      )
    })

    it('uses the latest AIB version for a new source when its default is missing', async () => {
      findDefaults.mockResolvedValue([])

      expect(
        await getDefaultStudyEmissionFactorVersions(Environment.COURSE_BC, true, undefined, [
          { source: Import.BaseEmpreinte, importVersionId: 'old-base' },
        ]),
      ).toEqual([
        { source: Import.BaseEmpreinte, importVersionId: 'old-base' },
        { source: Import.AIB, importVersionId: 'aib' },
      ])
    })

    it('keeps inherited versions when no new sources are needed', async () => {
      findDefaults.mockResolvedValue([])

      expect(
        await getDefaultStudyEmissionFactorVersions(Environment.COURSE_BC, false, undefined, [
          { source: Import.BaseEmpreinte, importVersionId: 'old-base' },
        ]),
      ).toEqual([{ source: Import.BaseEmpreinte, importVersionId: 'old-base' }])
    })

    it('keeps the configured AIB default instead of the latest version', async () => {
      findDefaults.mockResolvedValue([
        baseVersion,
        { source: Import.AIB, importVersionId: 'fixed-aib', importVersion: { source: Import.AIB } },
      ])

      expect(await getDefaultStudyEmissionFactorVersions(Environment.COURSE_BC, true)).toContainEqual({
        source: Import.AIB,
        importVersionId: 'fixed-aib',
      })
    })

    it('still requires defaults for other sources when the AIB fallback is enabled', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
      findDefaults.mockResolvedValue([])

      await expect(getDefaultStudyEmissionFactorVersions(Environment.COURSE_BC, true)).rejects.toThrow(
        'missingDefaultEmissionFactorVersions',
      )
      consoleError.mockRestore()
    })

    it('rejects a default whose version belongs to a different source', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
      findDefaults.mockResolvedValue([{ ...baseVersion, importVersion: { source: Import.ABC } }])

      await expect(getDefaultStudyEmissionFactorVersions(Environment.COURSE_BC, false)).rejects.toThrow(
        'missingDefaultEmissionFactorVersions',
      )
      consoleError.mockRestore()
    })

    describe('adding a source to a study', () => {
      const findStudy = prismaClient.study.findFirst as jest.Mock
      const findDefault = prismaClient.environmentDefaultEmissionFactorVersion.findUnique as jest.Mock
      const findLatest = prismaClient.emissionFactorImportVersion.findFirst as jest.Mock
      const createMany = prismaClient.studyEmissionFactorVersion.createMany as jest.Mock

      beforeEach(() => {
        jest.mocked(getSourcesForEnv).mockResolvedValue([Import.AIB, Import.BaseEmpreinte])
      })

      it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
        'adds the configured version for %s',
        async (environment) => {
          findStudy.mockResolvedValue({ id: 'study', organizationVersion: { environment } })
          findDefault.mockResolvedValue({ importVersionId: 'fixed', importVersion: { source: Import.AIB } })

          await addSourceToStudy(Import.AIB, 'study')

          expect(createMany).toHaveBeenCalledWith({
            data: { studyId: 'study', source: Import.AIB, importVersionId: 'fixed' },
            skipDuplicates: true,
          })
          expect(findLatest).not.toHaveBeenCalled()
        },
      )

      it('uses the latest version outside training', async () => {
        findStudy.mockResolvedValue({ id: 'study', organizationVersion: { environment: Environment.BC } })
        findLatest.mockResolvedValue({ id: 'latest', source: Import.AIB })

        await addSourceToStudy(Import.AIB, 'study')

        expect(createMany).toHaveBeenCalledWith({
          data: { studyId: 'study', source: Import.AIB, importVersionId: 'latest' },
          skipDuplicates: true,
        })
        expect(findDefault).not.toHaveBeenCalled()
      })

      it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
        'adds the latest AIB version when the training default is missing in %s',
        async (environment) => {
          findStudy.mockResolvedValue({ id: 'study', organizationVersion: { environment } })
          findDefault.mockResolvedValue(null)
          findLatest.mockResolvedValue({ id: 'latest-aib', source: Import.AIB })

          await addSourceToStudy(Import.AIB, 'study')

          expect(createMany).toHaveBeenCalledWith({
            data: { studyId: 'study', source: Import.AIB, importVersionId: 'latest-aib' },
            skipDuplicates: true,
          })
        },
      )

      it.each([null, { importVersionId: 'wrong', importVersion: { source: Import.ABC } }])(
        'logs and skips a missing or invalid training default for other sources',
        async (defaultVersion) => {
          const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
          findStudy.mockResolvedValue({ id: 'study', organizationVersion: { environment: Environment.COURSE_BC } })
          findDefault.mockResolvedValue(defaultVersion)

          await addSourceToStudy(Import.BaseEmpreinte, 'study')

          expect(consoleError).toHaveBeenCalledWith('getStudySourceImportVersion: missing or invalid default', {
            environment: Environment.COURSE_BC,
            source: Import.BaseEmpreinte,
          })
          expect(createMany).not.toHaveBeenCalled()
          consoleError.mockRestore()
        },
      )
    })
  })
})
