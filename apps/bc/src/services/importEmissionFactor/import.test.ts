import {
  EmissionFactorBase,
  EmissionFactorStatus,
  Environment,
  Import,
  SubPost,
  Unit,
} from '@abc-transitionbascarbone/common/db/enums'
import { getEnvVar } from '@abc-transitionbascarbone/common/utils/environment'
import { expect } from '@jest/globals'
import ExcelJS from 'exceljs'
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  getBaseFunc,
  getEmissionFactorOverrideData,
  getEmissionFactorPartOverrideData,
  getSourcesForEnv,
  getSubPosts,
  ImportEmissionFactor,
} from './import'
import { parseEmissionFactorFile } from './parseXlsx'

// TODO : remove these mocks. Should not be mocked but tests fail if not
jest.mock('../file', () => ({ download: jest.fn() }))
jest.mock('../auth', () => ({ auth: jest.fn() }))
jest.mock('uuid', () => ({ v4: jest.fn() }))

jest.mock('../permissions/study', () => ({ canReadStudy: jest.fn() }))
jest.mock('../../utils/study', () => ({ getAccountRoleOnStudy: jest.fn() }))
jest.mock('next-intl/server', () => ({
  getTranslations: jest.fn(() => (key: string) => key),
}))
jest.mock('@abc-transitionbascarbone/common/utils/environment', () => ({ getEnvVar: jest.fn() }))

describe('import Service', () => {
  describe('parseEmissionFactorFile', () => {
    it.each(['csv', 'xlsx'] as const)('should preserve decimal values from %s overrides', async (extension) => {
      const directory = mkdtempSync(join(tmpdir(), 'fe-overrides-'))
      const file = join(directory, `overrides.${extension}`)
      const rows = ['128,3389168', '128.3389168', 128.3389168, 0].map((value, index) => ({
        "Identifiant de l'élément": `00${index}`,
        "Statut de l'élément": 'Valide générique',
        Type_Ligne: index === 0 ? 'Poste' : 'Élément',
        'Total poste non décomposé': value,
        CO2f: value,
        Incertitude: '12,5',
      }))
      try {
        const headers = Object.keys(rows[0])
        if (extension === 'csv') {
          writeFileSync(file, [headers, ...rows.map(Object.values)].map((row) => row.join(';')).join('\n'))
        } else {
          const workbook = new ExcelJS.Workbook()
          const sheet = workbook.addWorksheet('Overrides')
          sheet.addRows([headers, ...rows.map(Object.values)])
          await workbook.xlsx.writeFile(file)
        }

        const parsed = await parseEmissionFactorFile(file)

        expect(parsed).toHaveLength(4)
        expect(parsed.map((row) => row.Total_poste_non_décomposé)).toEqual([128.3389168, 128.3389168, 128.3389168, 0])
        expect(parsed.map((row) => row.CO2f)).toEqual([128.3389168, 128.3389168, 128.3389168, 0])
        expect(parsed.map((row) => row.Incertitude)).toEqual([12.5, 12.5, 12.5, 12.5])
        expect(parsed.map((row) => row["Identifiant_de_l'élément"])).toEqual(['000', '001', '002', '003'])
        expect(parsed[0].Type_Ligne).toBe('Poste')
      } finally {
        unlinkSync(file)
        rmdirSync(directory)
      }
    })

    it.each([',', '\t', '|'])('detects CSV delimiter %j while preserving quoted text', async (delimiter) => {
      const directory = mkdtempSync(join(tmpdir(), 'fe-overrides-'))
      const file = join(directory, 'overrides.csv')
      try {
        writeFileSync(
          file,
          [
            ["Identifiant de l'élément", "Statut de l'élément", 'CO2f', 'Nom base français'].join(delimiter),
            ['001', 'Valide générique', '"128,3"', '"Test; avec, séparateurs"'].join(delimiter),
          ].join('\n'),
        )
        const [row] = await parseEmissionFactorFile(file)
        expect(row["Identifiant_de_l'élément"]).toBe('001')
        expect(row.CO2f).toBe(128.3)
        expect(row.Nom_base_français).toBe('Test; avec, séparateurs')
      } finally {
        unlinkSync(file)
        rmdirSync(directory)
      }
    })

    it('detects a semicolon CSV with separators and newlines in quoted headers', async () => {
      const directory = mkdtempSync(join(tmpdir(), 'fe-overrides-'))
      const file = join(directory, 'overrides.csv')
      try {
        writeFileSync(
          file,
          '\uFEFF"Note, avec\nvirgule";Identifiant de l\'élément;Statut de l\'élément;CO2f\n"Texte";001;Valide générique;1,5',
        )
        const [row] = await parseEmissionFactorFile(file)
        expect(row["Identifiant_de_l'élément"]).toBe('001')
        expect(row.CO2f).toBe(1.5)
      } finally {
        unlinkSync(file)
        rmdirSync(directory)
      }
    })

    it('honors an Excel CSV separator hint', async () => {
      const directory = mkdtempSync(join(tmpdir(), 'fe-overrides-'))
      const file = join(directory, 'overrides.csv')
      try {
        writeFileSync(file, "sep=;\nIdentifiant de l'élément;Statut de l'élément;CO2f\n001;Valide générique;1,5")
        const [row] = await parseEmissionFactorFile(file)
        expect(row["Identifiant_de_l'élément"]).toBe('001')
        expect(row.CO2f).toBe(1.5)
      } finally {
        unlinkSync(file)
        rmdirSync(directory)
      }
    })

    it('uses the first populated XLSX row as headers and reads formula results', async () => {
      const directory = mkdtempSync(join(tmpdir(), 'fe-overrides-'))
      const file = join(directory, 'overrides.xlsx')
      try {
        const workbook = new ExcelJS.Workbook()
        const sheet = workbook.addWorksheet('Overrides')
        sheet.addRow([])
        sheet.addRow(["Identifiant de l'élément", "Statut de l'élément", 'CO2f', 'Nom base français'])
        sheet.addRow(['001', 'Valide générique', { formula: '1+2', result: 3 }, 'Test'])
        await workbook.xlsx.writeFile(file)

        const [row] = await parseEmissionFactorFile(file)
        expect(row["Identifiant_de_l'élément"]).toBe('001')
        expect(row.CO2f).toBe(3)
        expect(row.Nom_base_français).toBe('Test')
      } finally {
        unlinkSync(file)
        rmdirSync(directory)
      }
    })

    it('does not turn a missing XLSX identifier into the string "undefined"', async () => {
      const directory = mkdtempSync(join(tmpdir(), 'fe-overrides-'))
      const file = join(directory, 'overrides.xlsx')
      try {
        const workbook = new ExcelJS.Workbook()
        const sheet = workbook.addWorksheet('Overrides')
        sheet.addRow(["Identifiant de l'élément", "Statut de l'élément", 'CO2f'])
        sheet.addRow([null, 'Valide générique', 3])
        await workbook.xlsx.writeFile(file)
        const [row] = await parseEmissionFactorFile(file)
        expect(row["Identifiant_de_l'élément"]).toBeUndefined()
      } finally {
        unlinkSync(file)
        rmdirSync(directory)
      }
    })
  })

  describe('getSourcesForEnv', () => {
    const mockGetEnvVar = jest.mocked(getEnvVar)

    beforeEach(() => {
      mockGetEnvVar.mockReset()
    })

    it('should retrieve sources for env', async () => {
      mockGetEnvVar.mockResolvedValue('BaseEmpreinte,Legifrance,NegaOctet,Manual,ADEME,CUT,ABC')

      const result = await getSourcesForEnv(Environment.BC)

      expect(result).toEqual([
        Import.BaseEmpreinte,
        Import.Legifrance,
        Import.NegaOctet,
        Import.Manual,
        Import.ADEME,
        Import.CUT,
        Import.ABC,
      ])
      expect(mockGetEnvVar).toHaveBeenCalledWith('FE_SOURCES_IMPORT', Environment.BC)
    })

    it('should not retrieve sources when env has no import', async () => {
      mockGetEnvVar.mockResolvedValue('')

      const result = await getSourcesForEnv(Environment.BC)

      expect(result).toEqual([])
    })

    it('uses the base environment sources for a course environment when no course-specific sources are configured', async () => {
      mockGetEnvVar.mockResolvedValueOnce('').mockResolvedValueOnce('BaseEmpreinte,ABC')

      expect(await getSourcesForEnv(Environment.COURSE_BC)).toEqual([Import.BaseEmpreinte, Import.ABC])
      expect(mockGetEnvVar).toHaveBeenNthCalledWith(1, 'FE_SOURCES_IMPORT', Environment.COURSE_BC)
      expect(mockGetEnvVar).toHaveBeenNthCalledWith(2, 'FE_SOURCES_IMPORT', Environment.BC)
    })

    it('prefers course-specific sources over the base environment sources', async () => {
      mockGetEnvVar.mockResolvedValueOnce('ABC')

      expect(await getSourcesForEnv(Environment.COURSE_BC)).toEqual([Import.ABC])
      expect(mockGetEnvVar).toHaveBeenCalledTimes(1)
    })
  })

  describe('getSubPosts', () => {
    const baseEF = {
      "Identifiant_de_l'élément": '123',
      Nom_base_français: 'test',
    }

    it('should return cold network if legifrance and cold', () => {
      const ef = {
        ...baseEF,
        reseau: 'froid' as ImportEmissionFactor['reseau'],
      }

      const result = getSubPosts(ef, Import.Legifrance)

      expect(result).toEqual([SubPost.ReseauxDeFroid])
    })

    it('should return hot network if legifrance and hot', () => {
      const ef = {
        ...baseEF,
        reseau: 'chaud' as ImportEmissionFactor['reseau'],
      }

      const result = getSubPosts(ef, Import.Legifrance)

      expect(result).toEqual([SubPost.ReseauxDeChaleurEtDeVapeur])
    })

    it('should return an error if legifrance and not hot or cold', () => {
      try {
        const ef = {
          ...baseEF,
          reseau: 'azerty' as ImportEmissionFactor['reseau'],
        }

        getSubPosts(ef, Import.Legifrance)

        expect(true).toBe(false)
      } catch (e) {
        // On ne peut pas gérer ce qui vient de e. Ici ca me parait ok d'avoir un any explicite.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        expect((e as any).message).toMatch('reseau is not provided for emission factor')
      }
    })

    it('should return numerique if negaoctet or cut', () => {
      const resultNegaoctet = getSubPosts(baseEF, Import.NegaOctet)
      expect(resultNegaoctet).toEqual([SubPost.UsagesNumeriques])
      const resultCut = getSubPosts(baseEF, Import.CUT)
      expect(resultCut).toEqual([SubPost.UsagesNumeriques])
    })

    it('should return electricity if aib', () => {
      const result = getSubPosts(baseEF, Import.AIB)
      expect(result).toEqual([SubPost.Electricite])
    })

    it('should return empty if bad id and base empreinte or giec', () => {
      expect(getSubPosts(baseEF, Import.BaseEmpreinte)).toEqual([])
      expect(getSubPosts(baseEF, Import.GIEC)).toEqual([])
    })

    it('should return subposts if good id and base empreinte or giec', () => {
      const ef = {
        ...baseEF,
        "Identifiant_de_l'élément": '48818',
      }
      expect(getSubPosts(ef, Import.BaseEmpreinte)).toEqual(
        expect.arrayContaining([
          SubPost.CombustiblesFossiles,
          SubPost.FretEntrant,
          SubPost.FretInterne,
          SubPost.FretSortant,
          SubPost.DeplacementsDomicileTravail,
          SubPost.DeplacementsProfessionnels,
          SubPost.ConsommationDEnergieEnFinDeVie,
          SubPost.UtilisationEnResponsabilite,
          SubPost.UtilisationEnDependance,
        ]),
      )
      expect(getSubPosts(ef, Import.GIEC)).toEqual(
        expect.arrayContaining([
          SubPost.CombustiblesFossiles,
          SubPost.FretEntrant,
          SubPost.FretInterne,
          SubPost.FretSortant,
          SubPost.DeplacementsDomicileTravail,
          SubPost.DeplacementsProfessionnels,
          SubPost.ConsommationDEnergieEnFinDeVie,
          SubPost.UtilisationEnResponsabilite,
          SubPost.UtilisationEnDependance,
        ]),
      )
    })
  })

  describe('getBaseFunc', () => {
    it('should return null for lots of import', () => {
      expect(getBaseFunc(Object.values(SubPost), Import.Legifrance)).toBeNull()
      expect(getBaseFunc(Object.values(SubPost), Import.NegaOctet)).toBeNull()
      expect(getBaseFunc(Object.values(SubPost), Import.CUT)).toBeNull()
    })

    it('should return market if AIB', () => {
      expect(getBaseFunc(Object.values(SubPost), Import.AIB)).toBe(EmissionFactorBase.MarketBased)
    })

    it('should return location if electricity and null otherwise for giec and base empreinte', () => {
      expect(getBaseFunc([SubPost.Electricite], Import.BaseEmpreinte)).toBe(EmissionFactorBase.LocationBased)
      expect(
        getBaseFunc([SubPost.Agriculture, SubPost.Electricite, SubPost.AchatsDeServices], Import.BaseEmpreinte),
      ).toBe(EmissionFactorBase.LocationBased)
      expect(getBaseFunc([SubPost.Agriculture, SubPost.AchatsDeServices], Import.BaseEmpreinte)).toBeNull()

      expect(getBaseFunc([SubPost.Electricite], Import.GIEC)).toBe(EmissionFactorBase.LocationBased)
      expect(getBaseFunc([SubPost.Agriculture, SubPost.Electricite, SubPost.AchatsDeServices], Import.GIEC)).toBe(
        EmissionFactorBase.LocationBased,
      )
      expect(getBaseFunc([SubPost.Agriculture, SubPost.AchatsDeServices], Import.GIEC)).toBeNull()
    })
  })

  describe('getEmissionFactorOverrideData', () => {
    it('should reuse the import mapping for all non-identifier EF fields', () => {
      const row: ImportEmissionFactor = {
        "Identifiant_de_l'élément": '48818',
        "Statut_de_l'élément": 'Archivé',
        Type_Ligne: 'Élément',
        Source: 'Source override',
        Type_poste: '',
        Localisation_géographique: 'France',
        'Sous-localisation_géographique_français': 'Paris',
        'Sous-localisation_géographique_anglais': 'Paris',
        Commentaire_français: 'Commentaire FR',
        Commentaire_anglais: 'Comment EN',
        Nom_poste_français: '',
        Nom_poste_anglais: '',
        Unité_français: 'kg',
        Unité_anglais: 'kg',
        Tags_français: 'tag fr',
        Tags_anglais: 'tag en',
        Nom_attribut_français: 'Attribut FR',
        Nom_attribut_anglais: 'Attribute EN',
        Nom_base_français: 'Nom FR',
        Nom_base_anglais: 'Name EN',
        Nom_frontière_français: 'Frontière FR',
        Nom_frontière_anglais: 'Boundary EN',
        Total_poste_non_décomposé: 42,
        CO2b: 3,
        CH4f: 4,
        CH4b: 5,
        Autres_GES: 6,
        N2O: 7,
        CO2f: 8,
        Incertitude: 50,
        Qualité: 1,
        Qualité_TeR: 0,
        Qualité_GR: 0,
        Qualité_TiR: 0,
        Qualité_C: 0,
        Code_gaz_supplémentaire_1: 'SF6',
        Valeur_gaz_supplémentaire_1: 9,
        Code_gaz_supplémentaire_2: '',
        Valeur_gaz_supplémentaire_2: 0,
      }

      const overrideData = getEmissionFactorOverrideData(row, Import.BaseEmpreinte, 'ef-id')

      expect(overrideData).not.toHaveProperty('importedId')
      expect(overrideData).not.toHaveProperty('importedFrom')
      expect(overrideData.status).toBe(EmissionFactorStatus.Archived)
      expect(overrideData.source).toBe('Source override')
      expect(overrideData.location).toBe('France')
      expect(overrideData.unit).toBe(Unit.KG)
      expect(overrideData.isMonetary).toBe(false)
      expect(overrideData.totalCo2).toBe(34)
      expect(overrideData.co2b).toBe(3)
      expect(overrideData.ch4f).toBe(4)
      expect(overrideData.ch4b).toBe(5)
      expect(overrideData.n2o).toBe(7)
      expect(overrideData.co2f).toBe(8)
      expect(overrideData.sf6).toBe(9)
      expect(overrideData.otherGES).toBe(6)
      expect(overrideData.technicalRepresentativeness).toBe(2)
      expect(overrideData.geographicRepresentativeness).toBe(2)
      expect(overrideData.temporalRepresentativeness).toBe(2)
      expect(overrideData.completeness).toBe(2)
      expect(overrideData.metaData).toEqual({
        updateMany: expect.arrayContaining([
          expect.objectContaining({
            where: { emissionFactorId: 'ef-id', language: 'fr' },
            data: expect.objectContaining({
              title: 'Nom FR',
              attribute: 'Attribut FR',
              frontiere: 'Frontière FR',
              tag: 'tag fr',
              location: 'Paris',
              comment: 'Commentaire FR',
            }),
          }),
          expect.objectContaining({
            where: { emissionFactorId: 'ef-id', language: 'en' },
            data: expect.objectContaining({
              title: 'Name EN',
              attribute: 'Attribute EN',
              frontiere: 'Boundary EN',
              tag: 'tag en',
              location: 'Paris',
              comment: 'Comment EN',
            }),
          }),
        ]),
      })
    })
  })

  describe('getEmissionFactorPartOverrideData', () => {
    it('should reuse the part import mapping for all non-identifier part fields', () => {
      const partRow: ImportEmissionFactor = {
        "Identifiant_de_l'élément": '48818',
        "Statut_de_l'élément": 'Valide générique',
        Type_Ligne: 'Poste',
        Source: 'Source override',
        Type_poste: 'Amont',
        Localisation_géographique: 'France',
        'Sous-localisation_géographique_français': '',
        'Sous-localisation_géographique_anglais': '',
        Commentaire_français: '',
        Commentaire_anglais: '',
        Nom_poste_français: 'Nom poste FR',
        Nom_poste_anglais: 'Part name EN',
        Unité_français: 'kg',
        Unité_anglais: 'kg',
        Tags_français: '',
        Tags_anglais: '',
        Nom_attribut_français: '',
        Nom_attribut_anglais: '',
        Nom_base_français: 'Nom FR',
        Nom_base_anglais: 'Name EN',
        Nom_frontière_français: '',
        Nom_frontière_anglais: '',
        Total_poste_non_décomposé: 20,
        CO2b: 1,
        CH4f: 2,
        CH4b: 3,
        Autres_GES: 4,
        N2O: 5,
        CO2f: 6,
        Incertitude: 0,
        Qualité: 0,
        Qualité_TeR: 0,
        Qualité_GR: 0,
        Qualité_TiR: 0,
        Qualité_C: 0,
        Code_gaz_supplémentaire_1: 'SF6',
        Valeur_gaz_supplémentaire_1: 7,
        Code_gaz_supplémentaire_2: '',
        Valeur_gaz_supplémentaire_2: 0,
      }

      const overrideData = getEmissionFactorPartOverrideData(partRow, 'part-id')

      expect(overrideData).not.toHaveProperty('type')
      expect(overrideData.totalCo2).toBe(24)
      expect(overrideData.co2b).toBe(1)
      expect(overrideData.ch4f).toBe(2)
      expect(overrideData.ch4b).toBe(3)
      expect(overrideData.n2o).toBe(5)
      expect(overrideData.co2f).toBe(6)
      expect(overrideData.sf6).toBe(7)
      expect(overrideData.otherGES).toBe(4)
      expect(overrideData.overrideRawCsv).toContain('Type_poste')
      expect(overrideData.metaData).toEqual({
        updateMany: expect.arrayContaining([
          expect.objectContaining({
            where: { emissionFactorPartId: 'part-id', language: 'fr' },
            data: { title: 'Nom poste FR' },
          }),
          expect.objectContaining({
            where: { emissionFactorPartId: 'part-id', language: 'en' },
            data: { title: 'Part name EN' },
          }),
        ]),
      })
    })
  })
})
