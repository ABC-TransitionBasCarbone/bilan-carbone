import { createMipEngineWithoutDefaults } from '@/lib/publicodes/mip-engine'
import model, { mipSeedResponses } from '@/lib/publicodes/mip-model-seed'
import { buildSurveyResponsesCsv } from '@/utils/surveyCsv'
import { describe, expect, it } from '@jest/globals'

const getValue = (header: string[], row: string[], name: string) => row[header.indexOf(name)]

describe('survey CSV export', () => {
  it('exports grouped answers and footprints without action questions', () => {
    const response = mipSeedResponses[0]
    const csv = buildSurveyResponsesCsv(
      model,
      mipSeedResponses.map((answer) => ({
        answers: JSON.stringify(answer),
        createdAt: new Date('2026-01-01T00:00:00Z'),
      })),
    )
    const [header, firstRow, secondRow, ...otherRows] = csv.split('\n').map((line) => line.split(';'))
    const engine = createMipEngineWithoutDefaults(model).setSituation(response.situation)
    const footprintRules = [
      'bilan',
      'DT',
      'DT . voiture',
      'DT . train',
      'DT . transports commun',
      'DT . deux roues',
      'DT . mobilité douce',
      'transport',
      'transport . voiture',
      'transport . train',
      'transport . transports commun',
      'transport . deux roues',
      'transport . mobilité douce',
      'transport . avion',
      'transport . taxi',
      'transport . hébergement',
      'alimentation',
      'alimentation . repas',
      'alimentation . déjeuner',
      'alimentation . déforestation',
      'alimentation . boisson',
      'alimentation . boisson . chaude',
      'alimentation . boisson . froide',
      'alimentation . boisson . eau en bouteille',
      'numérique',
      'numérique . ia',
      'numérique . visio',
      'numérique . appareils',
      'bureaux',
      'bureaux . déchets',
      'bureaux . énergie',
    ]

    expect(header.slice(0, 3)).toEqual(['Index reponse', 'Date reponse', 'bilan'])
    expect(new Set(header).size).toBe(header.length)
    for (const row of [firstRow, secondRow, ...otherRows]) {
      expect(row).toHaveLength(header.length)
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
    expect(getValue(header, firstRow, 'DT . voiture')).toBe('0')
    expect(getValue(header, firstRow, 'DT . filtrage')).toBe(String(response.situation['DT . filtrage']))
    expect(getValue(header, firstRow, 'transport . train . présent')).toBe('non')
    expect(getValue(header, secondRow, 'transport . train . présent')).toBe('oui')
    expect(header).toContain('transport . train . km')
    expect(header).toContain('alimentation . boisson . eau en bouteille')
    expect(header).not.toContain('DT . voiture . sans voiture . type')
    expect(header).not.toContain('DT . voiture . faire du covoiturage . nombre de covoitureurs')
    expect(header.some((name) => name.startsWith('transport . voiture . boulot . '))).toBe(false)

    const categories = header.slice(3).map((name) => name.split(' . ')[0])
    expect([...new Set(categories)]).toEqual(['DT', 'transport', 'alimentation', 'numérique', 'bureaux'])
    expect(categories).toEqual([...categories].sort((a, b) => categories.indexOf(a) - categories.indexOf(b)))

    const carColumns = header.filter((name) => name.startsWith('DT . voiture . '))
    expect(header.slice(header.indexOf(carColumns[0]), header.indexOf(carColumns[0]) + carColumns.length)).toEqual(
      carColumns,
    )
    const hotDrinkColumns = header.filter(
      (name) => name === 'alimentation . boisson . chaude' || name.startsWith('alimentation . boisson . chaude . '),
    )
    expect(
      header.slice(header.indexOf(hotDrinkColumns[0]), header.indexOf(hotDrinkColumns[0]) + hotDrinkColumns.length),
    ).toEqual(hotDrinkColumns)
  })

  it('uses each response without applying unanswered question defaults', () => {
    const model = {
      bilan: { somme: ['transport'] },
      transport: { somme: ['train'] },
      'transport . train': { valeur: 'km * 2' },
      'transport . train . km': { question: 'Distance ?', 'par défaut': 100 },
    }
    const createdAt = new Date('2026-01-01T00:00:00Z')
    const [header, first, second] = buildSurveyResponsesCsv(model, [
      { createdAt, answers: { situation: { 'transport . train . km': 3 } } },
      { createdAt, answers: { situation: {} } },
    ])
      .split('\n')
      .map((line) => line.split(';'))

    expect(getValue(header, first, 'bilan')).toBe('6')
    expect(getValue(header, second, 'bilan')).toBe('0')
    expect(getValue(header, first, 'transport . train . km')).toBe('3')
    expect(getValue(header, second, 'transport . train . km')).toBe('')
    expect(header).not.toContain('DT')
  })

  it('rounds footprints up without rounding answers or filling unanswered questions', () => {
    const model = {
      bilan: { somme: ['transport'] },
      transport: { somme: ['train'] },
      'transport . train': { valeur: 'km * 2' },
      'transport . train . km': { question: 'Distance ?', 'par défaut': 100 },
    }
    const createdAt = new Date('2026-01-01T00:00:00Z')
    const [header, first, second] = buildSurveyResponsesCsv(model, [
      { createdAt, answers: { situation: { 'transport . train . km': 0.6 } } },
      { createdAt, answers: { situation: {} } },
    ])
      .split('\n')
      .map((line) => line.split(';'))

    expect(getValue(header, first, 'bilan')).toBe('2')
    expect(getValue(header, first, 'transport . train')).toBe('2')
    expect(getValue(header, first, 'transport . train . km')).toBe('0.6')
    expect(getValue(header, second, 'bilan')).toBe('0')
    expect(getValue(header, second, 'transport . train . km')).toBe('')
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
    const [header, row] = buildSurveyResponsesCsv(model, [
      {
        createdAt: new Date('2026-01-01T00:00:00Z'),
        answers: { situation: { 'énergie . choix': 'oui', 'énergie . solaire . quantité': 4 } },
      },
    ])
      .split('\n')
      .map((line) => line.split(';'))

    expect(getValue(header, row, 'bilan')).toBe('8')
    expect(getValue(header, row, 'énergie . solaire')).toBe('8')
    expect(getValue(header, row, 'énergie . éolien')).toBe('3')
    expect(getValue(header, row, 'énergie . solaire . quantité')).toBe('4')
    expect(header).not.toContain('transport')
  })

  it('fails instead of exporting a non-numeric footprint', () => {
    const model = { bilan: { valeur: "'invalide'" } }

    expect(() => buildSurveyResponsesCsv(model, [{ createdAt: new Date(), answers: { situation: {} } }])).toThrow(
      'Invalid footprint value for "bilan" in response 1',
    )
  })
})
