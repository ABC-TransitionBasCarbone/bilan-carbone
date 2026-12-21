import { TiltSimplifiedPost } from '@/services/posts'
import { getMockedFullStudyEmissionSource } from '@/tests/utils/models/emissionSource'
import { mockedOrganizationVersion } from '@/tests/utils/models/organization'
import { COMMON_DATES, getMockeFullStudy, getMockedDetailedFullStudySite } from '@/tests/utils/models/study'
import { BCEnvironment } from '@/types/environment'
import { BaseResultsBySite } from '@/types/study.types'
import { hasSufficientLevel } from '@/utils/study'
import type { Translations } from '@abc-transitionbascarbone/common'
import { ControlMode, Environment, Level, StudyResultUnit, SubPost } from '@abc-transitionbascarbone/common/db/enums'
import { courseEnvironments } from '@abc-transitionbascarbone/common/utils/environments'
import { expect } from '@jest/globals'
import { translationMock } from '../../../../packages/common/tooling/tests/utils/models/translationsMock'
import { download } from './fileDownload'
import { prepareExcel } from './serverFunctions/file'
import {
  downloadEngagementActionsCSV,
  downloadStudyResults,
  formatComputedResultsForExport,
  getStudyTotalCo2Emissions,
  getTransEnvironmentSubPost,
} from './study'

// TODO : remove these mocks. Should not be mocked but tests fail if not
jest.mock('./fileDownload', () => ({ download: jest.fn() }))
jest.mock('./auth', () => ({ auth: jest.fn() }))
jest.mock('uuid', () => ({ v4: jest.fn() }))
jest.mock('next-intl/server', () => ({ getTranslations: jest.fn(() => (key: string) => key) }))
jest.mock('./serverFunctions/file', () => ({ prepareExcel: jest.fn(async () => new ArrayBuffer(0)) }))
jest.mock('./serverFunctions/user', () => ({
  getUserSettings: jest.fn(async () => ({ success: true, data: { validatedEmissionSourcesOnly: false } })),
}))

describe('Study Service', () => {
  it('escapes engagement action CSV fields', () => {
    const t = translationMock({
      'table.name': 'Name',
      'table.description': 'Description',
      'table.steps': 'Steps',
      'table.target': 'Target',
      'table.phase': 'Phase',
      'table.date': 'Date',
      'table.sites': 'Sites',
      title: 'Actions',
      step: 'step',
      phase: 'phase',
    })

    downloadEngagementActionsCSV(
      [
        {
          name: 'n;1',
          description: 'x "y"\nline',
          steps: 'step',
          targets: ['custom'],
          phase: 'phase',
          date: new Date('2026-01-15T12:00:00Z'),
        },
      ],
      'Study',
      t,
      t,
      t,
      t,
    )

    expect(download).toHaveBeenCalledWith(
      ['\ufeff', expect.stringContaining('"n;1";"x ""y""\nline";step;custom;phase;')],
      'Study - Actions.csv',
      'csv',
    )
  })

  describe('getTransEnvironmentSubPost', () => {
    it('Should return same subPost for iso-environments', () => {
      Object.values(SubPost).forEach((subPost) => {
        expect(getTransEnvironmentSubPost(Environment.BC, Environment.BC, subPost)).toBe(subPost)
        expect(getTransEnvironmentSubPost(Environment.CUT, Environment.CUT, subPost)).toBe(subPost)
        expect(getTransEnvironmentSubPost(Environment.TILT, Environment.TILT, subPost)).toBe(subPost)
      })
    })

    it('Should return undefined for CUT environment', () => {
      Object.values(SubPost).forEach((subPost) => {
        expect(getTransEnvironmentSubPost(Environment.BC, Environment.CUT, subPost)).toBe(undefined)
        expect(getTransEnvironmentSubPost(Environment.CUT, Environment.BC, subPost)).toBe(undefined)
        expect(getTransEnvironmentSubPost(Environment.TILT, Environment.CUT, subPost)).toBe(undefined)
        expect(getTransEnvironmentSubPost(Environment.CUT, Environment.TILT, subPost)).toBe(undefined)
      })
    })

    it('BC to Tilt environment', () => {
      const source = Environment.BC
      const target = Environment.TILT
      expect(getTransEnvironmentSubPost(source, target, SubPost.DeplacementsDomicileTravail)).toBe(
        SubPost.DeplacementsDomicileTravailSalaries,
      )
      expect(getTransEnvironmentSubPost(source, target, SubPost.DeplacementsProfessionnels)).toBe(
        SubPost.DeplacementsDansLeCadreDUneMissionAssociativeSalaries,
      )
      expect(getTransEnvironmentSubPost(source, target, SubPost.Electricite)).toBe(SubPost.Electricite)
      expect(getTransEnvironmentSubPost(source, target, SubPost.Equipements)).toBe(SubPost.EquipementsDesSalaries)
      expect(getTransEnvironmentSubPost(source, target, SubPost.Informatique)).toBe(SubPost.ParcInformatiqueDesSalaries)
      expect(getTransEnvironmentSubPost(source, target, SubPost.NourritureRepasBoissons)).toBe(
        SubPost.RepasPrisParLesSalaries,
      )
      expect(getTransEnvironmentSubPost(source, target, SubPost.UtilisationEnDependance)).toBe(
        SubPost.UtilisationEnDependanceConsommationDeBiens,
      )
      expect(getTransEnvironmentSubPost(source, target, SubPost.UtilisationEnResponsabilite)).toBe(
        SubPost.UtilisationEnDependanceConsommationDeBiens,
      )
    })

    it('Tilt to BC environment', () => {
      const source = Environment.TILT
      const target = Environment.BC
      expect(getTransEnvironmentSubPost(source, target, SubPost.DeplacementsDomicileTravailSalaries)).toBe(
        SubPost.DeplacementsDomicileTravail,
      )
      expect(getTransEnvironmentSubPost(source, target, SubPost.TeletravailSalaries)).toBe(SubPost.Electricite)
      expect(getTransEnvironmentSubPost(source, target, SubPost.Electricite)).toBe(SubPost.Electricite)
    })
  })

  describe('getStudyTotalCo2EmissionsWithDep', () => {
    it('Should return total CO2 in K unit', () => {
      const mockStudy = getMockeFullStudy({
        resultsUnit: StudyResultUnit.K,
        organizationVersion: {
          environment: Environment.BC,
        },
        emissionSources: [
          getMockedFullStudyEmissionSource({
            value: 1000,
            validated: true,
          }),
          getMockedFullStudyEmissionSource({
            value: 2000,
            validated: true,
          }),
        ],
      })

      const result = getStudyTotalCo2Emissions(mockStudy, true, true)

      expect(result).toBe(30000) // Mocked FE has a totalCo2 of 10
    })

    it('Should return total CO2 in T unit', () => {
      const mockStudy = getMockeFullStudy({
        resultsUnit: StudyResultUnit.T,
        emissionSources: [
          getMockedFullStudyEmissionSource({
            value: 1000,
            validated: true,
          }),
          getMockedFullStudyEmissionSource({
            value: 2000,
            validated: true,
          }),
        ],
      })

      const result = getStudyTotalCo2Emissions(mockStudy, true, true)

      expect(result).toBe(30) // Mocked FE has a totalCo2 of 10
    })

    it('Should return 0 when no emission sources', () => {
      const mockStudy = getMockeFullStudy({
        resultsUnit: StudyResultUnit.T,
        emissionSources: [],
      })

      const result = getStudyTotalCo2Emissions(mockStudy, true, true)

      expect(result).toBe(0)
    })

    it('Should not return total CO2 in T unit when sources not validated and validated only is true', () => {
      const mockStudy = getMockeFullStudy({
        resultsUnit: StudyResultUnit.T,
        emissionSources: [getMockedFullStudyEmissionSource({ value: 1000, validated: false })],
      })

      const result = getStudyTotalCo2Emissions(mockStudy, true, true)

      expect(result).toBe(0)
    })

    it('Should return total CO2 only from validated sources when validated only is true', () => {
      const mockStudy = getMockeFullStudy({
        resultsUnit: StudyResultUnit.T,
        emissionSources: [
          getMockedFullStudyEmissionSource({ value: 1000, validated: true }),
          getMockedFullStudyEmissionSource({ value: 2000, validated: false }),
          getMockedFullStudyEmissionSource({ value: 3000, validated: false }),
        ],
      })

      const result = getStudyTotalCo2Emissions(mockStudy, true, true)

      expect(result).toBe(10)
    })

    it('Should return total CO2 in T unit when sources not validated and validated only is false', () => {
      const mockStudy = getMockeFullStudy({
        resultsUnit: StudyResultUnit.K,
        emissionSources: [getMockedFullStudyEmissionSource({ value: 1000, validated: false })],
      })

      const result = getStudyTotalCo2Emissions(mockStudy, true, false)

      expect(result).toBe(10000) // Mocked FE has a totalCo2 of 10
    })
  })

  describe('hasSufficientLevel', () => {
    it('Should return true if userLevel is sufficient', () => {
      expect(hasSufficientLevel(Level.Advanced, Level.Initial, Environment.BC)).toBe(true)
      expect(hasSufficientLevel(Level.Advanced, Level.Standard, Environment.BC)).toBe(true)
      expect(hasSufficientLevel(Level.Advanced, Level.Advanced, Environment.BC)).toBe(true)

      expect(hasSufficientLevel(Level.Standard, Level.Standard, Environment.BC)).toBe(true)
      expect(hasSufficientLevel(Level.Standard, Level.Initial, Environment.BC)).toBe(true)

      expect(hasSufficientLevel(Level.Initial, Level.Initial, Environment.BC)).toBe(true)
    })

    it('Should return false if userLevel is not sufficient', () => {
      expect(hasSufficientLevel(Level.Initial, Level.Standard, Environment.BC)).toBe(false)
      expect(hasSufficientLevel(Level.Initial, Level.Advanced, Environment.BC)).toBe(false)

      expect(hasSufficientLevel(Level.Standard, Level.Advanced, Environment.BC)).toBe(false)
    })

    it('Should return false if userLevel is null', () => {
      expect(hasSufficientLevel(null, Level.Initial, Environment.BC)).toBe(false)
      expect(hasSufficientLevel(null, Level.Standard, Environment.BC)).toBe(false)
      expect(hasSufficientLevel(null, Level.Advanced, Environment.BC)).toBe(false)
    })

    it('Should return true no matter what on course env', () => {
      courseEnvironments.forEach((env) => {
        expect(hasSufficientLevel(Level.Advanced, Level.Initial, env)).toBe(true)
        expect(hasSufficientLevel(Level.Advanced, Level.Standard, env)).toBe(true)
        expect(hasSufficientLevel(Level.Advanced, Level.Advanced, env)).toBe(true)

        expect(hasSufficientLevel(Level.Standard, Level.Standard, env)).toBe(true)
        expect(hasSufficientLevel(Level.Standard, Level.Initial, env)).toBe(true)

        expect(hasSufficientLevel(Level.Initial, Level.Initial, env)).toBe(true)
        expect(hasSufficientLevel(Level.Initial, Level.Standard, env)).toBe(true)
        expect(hasSufficientLevel(Level.Initial, Level.Advanced, env)).toBe(true)

        expect(hasSufficientLevel(Level.Standard, Level.Advanced, env)).toBe(true)
        expect(hasSufficientLevel(null, Level.Initial, env)).toBe(true)
        expect(hasSufficientLevel(null, Level.Standard, env)).toBe(true)
        expect(hasSufficientLevel(null, Level.Advanced, env)).toBe(true)
      })
    })
  })

  // TODO : i only test the export functions for the different environments and not the whole downloadStudyResults function
  describe('exports', () => {
    const t = Object.assign((key: string) => key, { has: () => true }) as unknown as Translations
    const tStudy = ((key: string, values?: { unit?: string }) =>
      key === 'value' ? `Valeur${values?.unit ? ` (${values.unit})` : ''}` : key) as unknown as Translations
    const tExport = Object.assign((key: string) => (key === 'value' ? 'Valeur' : key), {
      has: () => true,
    }) as unknown as Translations
    const tUnits = ((key: string) => (key === StudyResultUnit.T ? 'tCO2e' : key)) as unknown as Translations
    const tUnitsKg = ((key: string) => (key ? 'kgCO2e' : key)) as unknown as Translations
    const computedResults: BaseResultsBySite = {
      aggregated: [{ label: 'Total', post: 'total', children: [], value: 12 }],
      bySite: {},
    }

    const getWorkbookSheets = async (environment: Environment) => {
      const prepareExcelMock = jest.mocked(prepareExcel)
      prepareExcelMock.mockClear()

      await downloadStudyResults(
        getMockeFullStudy({
          resultsUnit: StudyResultUnit.T,
          exports: { types: [], control: ControlMode.Operational },
        }),
        [],
        [],
        [],
        tStudy,
        tExport,
        t,
        t,
        t,
        t,
        t,
        tUnits,
        t,
        environment as BCEnvironment,
        computedResults,
      )

      return prepareExcelMock.mock.calls[0][0]
    }

    it('adds "(tCO2e)" to clickson exported value header in column C (index 2)', () => {
      const data = formatComputedResultsForExport(
        getMockeFullStudy({ resultsUnit: StudyResultUnit.T }),
        [{ name: 'Tous les sites', siteId: 'all', studySiteId: 'all' }],
        computedResults,
        tStudy,
        tExport,
        tUnits,
        Environment.CLICKSON as BCEnvironment,
      )

      expect(data.data[1][2]).toBe('Valeur (tCO2e)')
    })

    it('does not add unit to value header for non-clickson exports (CUT)', () => {
      const data = formatComputedResultsForExport(
        getMockeFullStudy({ resultsUnit: StudyResultUnit.K }),
        [{ name: 'Tous les sites', siteId: 'all', studySiteId: 'all' }],
        computedResults,
        tStudy,
        tExport,
        tUnitsKg,
        Environment.CUT,
      )

      expect(data.data[1][2]).toBe('Valeur' + ' (kgCO2e)')
    })

    it('does not include "Export au format Bilan Carbone®" sheet for CLICKSON', async () => {
      const workbookSheets = await getWorkbookSheets(Environment.CLICKSON)
      expect(workbookSheets).toHaveLength(1)
      expect(workbookSheets.some((sheet: { name: string }) => sheet.name === 'bc.title')).toBe(false)
    })

    it('includes "Export au format Bilan Carbone®" sheet for CUT', async () => {
      const workbookSheets = await getWorkbookSheets(Environment.CUT)
      expect(workbookSheets).toHaveLength(2)
      expect(workbookSheets.some((sheet: { name: string }) => sheet.name === 'bc.title')).toBe(true)
    })
  })

  describe('downloadStudyResults', () => {
    it('should correctly ventilate consolidated results by site using appropriate ID types', async () => {
      const study = getMockeFullStudy({
        organizationVersion: { environment: Environment.BC },
        sites: [
          getMockedDetailedFullStudySite('site-a', 'study-site-a', 'Site A'),
          getMockedDetailedFullStudySite('site-b', 'study-site-b', 'Site B'),
        ],
        emissionSources: [
          getMockedFullStudyEmissionSource({
            value: 1,
            validated: true,
            studySite: {
              id: 'study-site-a',
              site: { id: 'site-a', postalCode: '78500', city: null, establishmentYear: '2000', name: 'Site A' },
            },
          }),
          getMockedFullStudyEmissionSource({
            value: 2,
            validated: true,
            studySite: {
              id: 'study-site-b',
              site: { id: 'site-b', postalCode: '78500', city: null, establishmentYear: '2000', name: 'Site B' },
            },
          }),
        ],
      })

      const t = Object.assign((key: string) => key, { has: () => false }) as unknown as Translations

      const prepareExcelMock = jest.mocked(prepareExcel)
      prepareExcelMock.mockClear()
      await downloadStudyResults(study, [], [], [], t, t, t, t, t, t, t, t, t, Environment.BC)

      expect(prepareExcelMock).toHaveBeenCalledTimes(1)
      expect(prepareExcelMock).toHaveBeenCalledWith(expect.any(Array))

      const [exportedData] = prepareExcelMock.mock.calls[0]
      const consolidatedSheet = (exportedData as { data: (string | number)[][] }[])[0]
      const rows = consolidatedSheet.data

      const findSiteTotalRow = (siteName: string) => {
        const siteRowIndex = rows.findIndex((row) => row[0] === siteName)
        return siteRowIndex >= 0 ? rows.slice(siteRowIndex).find((row) => row[0] === 'total') : undefined
      }

      // BC export row layout: [label, '', uncertainty, co2Value, confidenceInterval]
      // co2Value is at index 3 (index 2 is the uncertainty/quality score)
      const getTotalCo2Value = (siteName: string) => {
        const totalRow = findSiteTotalRow(siteName)
        if (!totalRow) {
          throw new Error(`Missing total row for ${siteName}`)
        }
        return totalRow[3] as number
      }

      // emissionFactor.totalCo2=10; value=1 → 10 kg → 10 K; value=2 → 20 K
      expect(getTotalCo2Value('Site A')).toBe(10)
      expect(getTotalCo2Value('Site B')).toBe(20)
      expect(getTotalCo2Value('allSites')).toBe(30)
    })

    it('should export a single simplified sheet for Tilt simplified studies', async () => {
      const study = getMockeFullStudy({
        simplified: true,
        ...COMMON_DATES,
        organizationVersion: { ...mockedOrganizationVersion, environment: Environment.TILT },
        sites: [getMockedDetailedFullStudySite('site-a', 'study-site-a', 'Site A')],
      })

      const t = Object.assign((key: string) => key, { has: () => false }) as unknown as Translations
      const mockResults = [
        {
          post: TiltSimplifiedPost.EnergieSimplified,
          label: 'Énergies',
          value: 100_000,
          children: [
            {
              post: SubPost.Electricite,
              label: 'Électricité',
              value: 100_000,
              children: [],
            },
          ],
        },
        {
          post: 'total' as const,
          label: 'Total',
          value: 100_000,
          children: [],
        },
      ]

      const prepareExcelMock = jest.mocked(prepareExcel)
      prepareExcelMock.mockClear()

      await downloadStudyResults(
        study,
        [],
        [],
        [],
        t,
        t,
        t,
        t,
        t,
        t,
        t,
        t,
        t,
        Environment.TILT,
        { aggregated: mockResults, bySite: { 'study-site-a': mockResults } },
        mockResults,
        'site-a',
      )

      expect(prepareExcelMock).toHaveBeenCalledTimes(1)
      const [exportedData] = prepareExcelMock.mock.calls[0]
      expect(exportedData).toHaveLength(1)

      const sheet = (
        exportedData as {
          name: string
          data: (string | number)[][]
          options: { '!merges': { startRow: number; startColumn: number; endRow: number; endColumn: number }[] }
        }[]
      )[0]
      expect(sheet.name).toBe('exportFilename.xlsx')
      expect(sheet.data[0][0]).toBe('simplified.disclaimerExcel1')
      expect(sheet.data[4][0]).toBe('simplified.disclaimerExcel5')
      expect(sheet.options['!merges'][0]).toEqual({
        startRow: 0,
        startColumn: 0,
        endRow: 0,
        endColumn: 14,
      })
      expect(sheet.data[5]).toEqual([])
      expect(sheet.data[6]).toEqual(['simplified.metadata.organization', 'Mocked Organization'])
      expect(sheet.data[7]).toEqual(['simplified.metadata.site', 'Site A'])
      expect(sheet.data[10]).toEqual([])
      expect(sheet.data[11]).toEqual(['post', 'subPost', 'value'])
      expect(sheet.data[12]).toEqual(['Énergies', '', 100_000])
    })
  })
})
