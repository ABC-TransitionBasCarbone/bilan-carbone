import { createMipEngineWithoutDefaults } from '@/lib/publicodes/mip-engine'
import model, { mipSeedResponses } from '@/lib/publicodes/mip-model-seed'
import { buildSurveyResponsesXlsx, getFootprintRules } from '@/utils/surveyXlsx'
import { describe, expect, it } from '@jest/globals'
import * as XLSX from 'xlsx'

type CellValue = string | number

const getRows = (content: string): CellValue[][] => {
  const workbook = XLSX.read(content, { type: 'base64' })
  expect(workbook.SheetNames).toEqual(['Reponses'])
  const worksheet = workbook.Sheets[workbook.SheetNames[0]]
  return XLSX.utils.sheet_to_json<CellValue[]>(worksheet, { header: 1, raw: true, defval: '' })
}

const getValue = (header: CellValue[], row: CellValue[], name: string) => row[header.indexOf(name)]

describe('survey XLSX export', () => {
  it('exports grouped answers and footprints without action questions', () => {
    const response = mipSeedResponses[0]
    const xlsx = buildSurveyResponsesXlsx(
      model,
      mipSeedResponses.map((answer) => ({
        answers: JSON.stringify(answer),
        createdAt: new Date('2026-01-01T00:00:00Z'),
      })),
    )
    const [header, firstRow, secondRow, ...otherRows] = getRows(xlsx)
    const engine = createMipEngineWithoutDefaults(model).setSituation(response.situation)
    const footprintRules = getFootprintRules(model, engine).filter((name) => name !== 'bilan')

    expect(header.slice(0, 3)).toEqual(['Index reponse', 'Date reponse', 'bilan'])
    expect(new Set(header).size).toBe(header.length)
    expect(firstRow.slice(0, 2)).toEqual([1, '2026-01-01T00:00:00.000Z'])
    for (const row of [firstRow, secondRow, ...otherRows]) {
      expect(row).toHaveLength(header.length)
      expect(getValue(header, row, 'bilan')).not.toBe('')
      expect(Number.isFinite(Number(getValue(header, row, 'bilan')))).toBe(true)
      for (const name of footprintRules) {
        expect(header).toContain(name)
        expect(getValue(header, row, name)).not.toBe('')
        expect(Number.isFinite(Number(getValue(header, row, name)))).toBe(true)
      }
    }
    expect(Number(getValue(header, firstRow, 'bilan'))).toBe(Math.ceil(Number(engine.evaluate('bilan').nodeValue)))
    expect(Number(getValue(header, firstRow, 'numérique'))).toBe(
      Math.ceil(Number(engine.evaluate('numérique').nodeValue)),
    )
    expect(getValue(header, firstRow, 'DT . voiture')).toBe(0)
    expect(getValue(header, firstRow, 'DT . filtrage')).toBe(response.situation['DT . filtrage'])
    expect(getValue(header, firstRow, 'transport . train . présent')).toBe('non')
    expect(getValue(header, secondRow, 'transport . train . présent')).toBe('oui')
    expect(header).toContain('transport . train . km')
    expect(header).toContain('alimentation . boisson . eau en bouteille')
    expect(header).not.toContain('DT . voiture . sans voiture . type')
    expect(header).not.toContain('DT . voiture . faire du covoiturage . nombre de covoitureurs')
    expect(header.some((name) => String(name).startsWith('transport . voiture . boulot . '))).toBe(false)

    const categories = header.slice(3).map((name) => String(name).split(' . ')[0])
    expect([...new Set(categories)]).toEqual(['DT', 'transport', 'alimentation', 'numérique', 'bureaux'])
    expect(categories).toEqual([...categories].sort((a, b) => categories.indexOf(a) - categories.indexOf(b)))

    const carColumns = header.filter((name) => String(name).startsWith('DT . voiture . '))
    expect(header.slice(header.indexOf(carColumns[0]), header.indexOf(carColumns[0]) + carColumns.length)).toEqual(
      carColumns,
    )
    const hotDrinkColumns = header.filter(
      (name) =>
        name === 'alimentation . boisson . chaude' || String(name).startsWith('alimentation . boisson . chaude . '),
    )
    expect(
      header.slice(header.indexOf(hotDrinkColumns[0]), header.indexOf(hotDrinkColumns[0]) + hotDrinkColumns.length),
    ).toEqual(hotDrinkColumns)
  })

  it('rounds footprints and uses each response without applying defaults', () => {
    const model = {
      bilan: { somme: ['transport'] },
      transport: { somme: ['train'] },
      'transport . train': { valeur: 'km * 2' },
      'transport . train . km': { question: 'Distance ?', 'par défaut': 100 },
    }
    const createdAt = new Date('2026-01-01T00:00:00Z')
    const [header, first, second, third] = getRows(
      buildSurveyResponsesXlsx(model, [
        { createdAt, answers: { situation: { 'transport . train . km': 3 } } },
        { createdAt, answers: { situation: { 'transport . train . km': 0.6 } } },
        { createdAt, answers: { situation: {} } },
      ]),
    )

    expect(getValue(header, first, 'bilan')).toBe(6)
    expect(getValue(header, first, 'transport . train . km')).toBe(3)
    expect(getValue(header, second, 'bilan')).toBe(2)
    expect(getValue(header, second, 'transport . train')).toBe(2)
    expect(getValue(header, second, 'transport . train . km')).toBe(0.6)
    expect(getValue(header, third, 'bilan')).toBe(0)
    expect(getValue(header, third, 'transport . train . km')).toBe('')
    expect(header).not.toContain('DT')
  })

  it('derives footprint columns from each model, including variation branches', () => {
    const model = {
      bilan: { somme: ['énergie'] },
      énergie: {
        variations: [{ si: 'choix', alors: { somme: ['solaire'] } }, { sinon: { somme: ['éolien'] } }],
      },
      'énergie . choix': { question: 'Choix ?', 'par défaut': 'non' },
      'énergie . solaire': { valeur: 'quantité * 2' },
      'énergie . solaire . quantité': { question: 'Quantité ?', 'par défaut': 0 },
      'énergie . éolien': { valeur: 3 },
    }
    const [header, row] = getRows(
      buildSurveyResponsesXlsx(model, [
        {
          createdAt: new Date('2026-01-01T00:00:00Z'),
          answers: { situation: { 'énergie . choix': 'oui', 'énergie . solaire . quantité': 4 } },
        },
      ]),
    )

    expect(getValue(header, row, 'bilan')).toBe(8)
    expect(getValue(header, row, 'énergie . solaire')).toBe(8)
    expect(getValue(header, row, 'énergie . éolien')).toBe(3)
    expect(getValue(header, row, 'énergie . solaire . quantité')).toBe(4)
    expect(header).not.toContain('transport')
  })

  it('exports kgCO2e rules as numeric footprint cells', () => {
    const model = {
      bilan: { somme: ['empreinte'] },
      empreinte: { unité: 'kgCO2e', valeur: '2.5 kgCO2e' },
    }
    const [header, row] = getRows(
      buildSurveyResponsesXlsx(model, [{ createdAt: new Date('2026-01-01T00:00:00Z'), answers: { situation: {} } }]),
    )

    expect(getValue(header, row, 'empreinte')).toBe(3)
  })

  it('fails instead of exporting a non-numeric footprint', () => {
    const model = { bilan: { valeur: "'invalide'" } }

    expect(() => buildSurveyResponsesXlsx(model, [{ createdAt: new Date(), answers: { situation: {} } }])).toThrow(
      'Invalid footprint value for "bilan" in response 1',
    )
  })
})
