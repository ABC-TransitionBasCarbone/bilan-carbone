import { CATEGORY_COLORS } from '@/constants/style'
import { createMipEngineWithoutDefaults } from '@/lib/publicodes/mip-engine'
import model, { mipSeedResponses } from '@/lib/publicodes/mip-model-seed'
import { buildSurveyResponsesXlsx } from '@/utils/surveyXlsx'
import { describe, expect, it } from '@jest/globals'
import ExcelJS from 'exceljs'

type CellValue = string | number | boolean
type TestCategory = [string, string, string]

const getWorksheet = async (content: ArrayBuffer): Promise<ExcelJS.Worksheet> => {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(content)
  expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual(['Reponses'])
  const worksheet = workbook.getWorksheet('Reponses')
  if (!worksheet) {
    throw new Error('Missing responses worksheet')
  }
  return worksheet
}

const getRows = (worksheet: ExcelJS.Worksheet): CellValue[][] =>
  Array.from({ length: worksheet.rowCount }, (_, row) =>
    Array.from({ length: worksheet.columnCount }, (_, column) => {
      const value = worksheet.getCell(row + 1, column + 1).value
      if (value === null) {
        return ''
      }
      if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
        throw new Error('Unexpected workbook cell value')
      }
      return value
    }),
  )

const getFillColor = (cell: ExcelJS.Cell): string | undefined =>
  cell.fill?.type === 'pattern' ? cell.fill.fgColor?.argb : undefined

const getValue = (header: CellValue[], row: CellValue[], name: string) => row[header.indexOf(name)]

const getLuminance = (color: string): number =>
  [0, 2, 4]
    .map((index) => Number.parseInt(color.slice(index, index + 2), 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0)

const getContrastRatio = (background: string, foreground: string): number => {
  const values = [getLuminance(background), getLuminance(foreground)].sort((a, b) => a - b)
  return (values[1] + 0.05) / (values[0] + 0.05)
}

const colors = { ...CATEGORY_COLORS }

const getFootprintColor = (color: string): string => {
  const channels = color.slice(1).match(/.{2}/g)
  if (!channels) {
    throw new Error(`Invalid category color "${color}"`)
  }

  return channels
    .map((channel) => Math.round(Number.parseInt(channel, 16) * 0.28 + 255 * 0.72))
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

describe('survey XLSX export', () => {
  it('rejects missing or invalid category colors', async () => {
    const model = { bilan: { valeur: 1 } }
    const categoryModel = { bilan: { somme: ['transport'] }, transport: { valeur: 1 } }
    await expect(buildSurveyResponsesXlsx(model, [], null)).rejects.toThrow('Invalid XLSX category colors')
    await expect(buildSurveyResponsesXlsx(model, [], {})).rejects.toThrow('Missing or invalid XLSX color')
    await expect(buildSurveyResponsesXlsx(model, [], { total: '#fff' })).rejects.toThrow(
      'Missing or invalid XLSX color',
    )
    const colorsWithoutTransport = Object.fromEntries(
      Object.entries(colors).filter(([category]) => category !== 'transport'),
    )
    await expect(buildSurveyResponsesXlsx(categoryModel, [], colorsWithoutTransport)).rejects.toThrow(
      'Missing or invalid XLSX color for category "transport"',
    )
    await expect(buildSurveyResponsesXlsx(categoryModel, [], { ...colors, transport: '#12zz56' })).rejects.toThrow(
      'Missing or invalid XLSX color for category "transport"',
    )
  })

  it('validates the server-owned color palette before evaluating responses', async () => {
    const previousColor = CATEGORY_COLORS.transport
    CATEGORY_COLORS.transport = 'invalid'
    try {
      await expect(
        buildSurveyResponsesXlsx({ bilan: { valeur: "'invalid'" } }, [
          { createdAt: new Date(), answers: { situation: {} } },
        ]),
      ).rejects.toThrow('Missing or invalid XLSX color for category "transport"')
    } finally {
      CATEGORY_COLORS.transport = previousColor
    }
  })

  it('exports grouped answers and footprints without action questions', async () => {
    const response = mipSeedResponses[0]
    const xlsx = await buildSurveyResponsesXlsx(
      model,
      mipSeedResponses.map((answer) => ({
        answers: JSON.stringify(answer),
        createdAt: new Date('2026-01-01T00:00:00Z'),
      })),
      colors,
    )
    const worksheet = await getWorksheet(xlsx)
    const [header, firstRow, secondRow, ...otherRows] = getRows(worksheet)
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
    for (const [name, color] of [
      ['DT . voiture', getFootprintColor(CATEGORY_COLORS.DT)],
      ['transport . train', getFootprintColor(CATEGORY_COLORS.transport)],
      ['alimentation . boisson . chaude', getFootprintColor(CATEGORY_COLORS.alimentation)],
      ['numérique', getFootprintColor(CATEGORY_COLORS.numérique)],
      ['bureaux', getFootprintColor(CATEGORY_COLORS.bureaux)],
    ]) {
      expect(header).toContain(name)
      expect(getFillColor(worksheet.getCell(1, header.indexOf(name) + 1))).toBe(`FF${color}`)
    }
    expect(getFillColor(worksheet.getCell(1, header.indexOf('DT . filtrage') + 1))).toBe(
      `FF${CATEGORY_COLORS.DT.slice(1).toUpperCase()}`,
    )

    expect(header.slice(0, 3)).toEqual(['Index reponse', 'Date reponse', 'bilan'])
    expect(new Set(header).size).toBe(header.length)
    expect(firstRow.slice(0, 2)).toEqual([1, '2026-01-01T00:00:00.000Z'])
    for (const [index, row] of [firstRow, secondRow, ...otherRows].entries()) {
      engine.setSituation(mipSeedResponses[index].situation)
      expect(row).toHaveLength(header.length)
      for (const name of ['bilan', ...footprintRules]) {
        expect(header).toContain(name)
        const value = engine.evaluate(name).nodeValue
        expect(getValue(header, row, name)).toBe(value === undefined ? '' : Math.ceil(Number(value)))
      }
    }
    engine.setSituation(response.situation)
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

  it.each([true, false])('uses readable category colors on headers only (responses: %s)', async (hasResponses) => {
    const categories: TestCategory[] = [
      ...Object.keys(CATEGORY_COLORS).filter((category) => category !== 'total'),
      'autre',
    ].map((category) => {
      const color = CATEGORY_COLORS[category] ?? CATEGORY_COLORS.total
      return [category, color.slice(1).toUpperCase(), getFootprintColor(color)]
    })
    const model = {
      bilan: { somme: categories.map(([category]) => category) },
      ...Object.fromEntries(
        categories.flatMap(([category]) => [
          [category, { somme: ['sous poste'] }],
          [`${category} . sous poste`, { valeur: 'quantité * 2' }],
          [`${category} . sous poste . quantité`, { question: 'Quantité ?', 'par défaut': 0 }],
        ]),
      ),
    }
    const content = await buildSurveyResponsesXlsx(
      model,
      hasResponses
        ? [
            {
              createdAt: new Date('2026-01-01T00:00:00Z'),
              answers: {
                situation: Object.fromEntries(
                  categories.map(([category]) => [`${category} . sous poste . quantité`, 1]),
                ),
              },
            },
          ]
        : [],
    )
    const worksheet = await getWorksheet(content)
    const [header] = getRows(worksheet)

    for (const [category, expectedAnswerFill, expectedFootprintFill] of categories) {
      for (const name of [category, `${category} . sous poste`, `${category} . sous poste . quantité`]) {
        const column = header.indexOf(name)
        expect(column).toBeGreaterThanOrEqual(0)
        for (const row of hasResponses ? [0, 1] : [0]) {
          const cell = worksheet.getCell(row + 1, column + 1)
          const background = getFillColor(cell)
          expect(Boolean(cell.font?.bold)).toBe(name.endsWith(' . quantité'))
          if (row === 0) {
            const foreground = cell.font?.color?.argb
            const isAnswer = name.endsWith(' . quantité')
            const expectedFill = isAnswer ? expectedAnswerFill : expectedFootprintFill
            expect(background).toBe(`FF${expectedFill}`)
            if (!background || !foreground) {
              throw new Error('Missing workbook colors')
            }
            const backgroundColor = background.slice(2)
            const expectedFont =
              getContrastRatio(backgroundColor, '000000') > getContrastRatio(backgroundColor, 'FFFFFF')
                ? 'FF000000'
                : 'FFFFFFFF'
            expect(foreground).toBe(expectedFont)
            expect(getContrastRatio(background.slice(2), foreground.slice(2))).toBeGreaterThanOrEqual(4.5)
          } else {
            expect(background).toBeUndefined()
            expect(cell.font?.color).toBeUndefined()
          }
        }
      }
    }
    const totalColumn = header.indexOf('bilan')
    expect(totalColumn).toBeGreaterThanOrEqual(0)
    expect(getFillColor(worksheet.getCell(1, totalColumn + 1))).toBe('FFB8D1FE')
  })

  it('rounds footprints and uses each response without applying defaults', async () => {
    const model = {
      bilan: { somme: ['transport'] },
      transport: { somme: ['train'] },
      'transport . train': { valeur: 'km * 2' },
      'transport . train . km': { question: 'Distance ?', 'par défaut': 100 },
    }
    const createdAt = new Date('2026-01-01T00:00:00Z')
    const [header, first, second, third, fourth] = getRows(
      await getWorksheet(
        await buildSurveyResponsesXlsx(model, [
          { createdAt, answers: { situation: { 'transport . train . km': 3 } } },
          { createdAt, answers: { situation: { 'transport . train . km': 0.6 } } },
          { createdAt, answers: { situation: {} } },
          { createdAt, answers: { situation: { 'transport . train . km': { valeur: 3 } } } },
        ]),
      ),
    )

    expect(getValue(header, first, 'bilan')).toBe(6)
    expect(getValue(header, first, 'transport . train . km')).toBe(3)
    expect(getValue(header, second, 'bilan')).toBe(2)
    expect(getValue(header, second, 'transport . train')).toBe(2)
    expect(getValue(header, second, 'transport . train . km')).toBe(0.6)
    expect(getValue(header, third, 'bilan')).toBe(0)
    expect(getValue(header, third, 'transport . train . km')).toBe('')
    expect(getValue(header, fourth, 'transport . train . km')).toBe('{"valeur":3}')
    expect(header).not.toContain('DT')
  })

  it('derives footprint columns from each model, including variation branches', async () => {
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
      await getWorksheet(
        await buildSurveyResponsesXlsx(model, [
          {
            createdAt: new Date('2026-01-01T00:00:00Z'),
            answers: { situation: { 'énergie . choix': 'oui', 'énergie . solaire . quantité': 4 } },
          },
        ]),
      ),
    )

    expect(getValue(header, row, 'bilan')).toBe(8)
    expect(getValue(header, row, 'énergie . solaire')).toBe(8)
    expect(getValue(header, row, 'énergie . éolien')).toBe(3)
    expect(getValue(header, row, 'énergie . solaire . quantité')).toBe(4)
    expect(header).not.toContain('transport')
  })

  it('exports kgCO2e rules as numeric footprint cells', async () => {
    const model = {
      bilan: { somme: ['empreinte'] },
      empreinte: { unité: 'kgCO2e', valeur: '2.5 kgCO2e' },
    }
    const [header, row] = getRows(
      await getWorksheet(
        await buildSurveyResponsesXlsx(model, [
          { createdAt: new Date('2026-01-01T00:00:00Z'), answers: { situation: {} } },
        ]),
      ),
    )

    expect(getValue(header, row, 'empreinte')).toBe(3)
  })

  it('fails instead of exporting a non-numeric footprint', async () => {
    const model = { bilan: { valeur: "'invalide'" } }

    await expect(
      buildSurveyResponsesXlsx(model, [{ createdAt: new Date(), answers: { situation: {} } }]),
    ).rejects.toThrow('Invalid footprint value for "bilan" in response 1')
  })

  it('leaves unavailable footprints blank without blocking other responses', async () => {
    const model = {
      bilan: { somme: ['empreinte'] },
      empreinte: { valeur: 'quantité * 2' },
      'empreinte . quantité': { question: 'Quantité ?' },
    }
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const [header, incomplete, complete] = getRows(
        await getWorksheet(
          await buildSurveyResponsesXlsx(model, [
            { createdAt: new Date(), answers: { situation: {} } },
            { createdAt: new Date(), answers: { situation: { 'empreinte . quantité': 3 } } },
          ]),
        ),
      )
      expect(getValue(header, incomplete, 'bilan')).toBe('')
      expect(getValue(header, incomplete, 'empreinte')).toBe('')
      expect(getValue(header, complete, 'bilan')).toBe(6)
      expect(getValue(header, complete, 'empreinte')).toBe(6)
      expect(warning).toHaveBeenCalledWith(
        'buildSurveyResponsesXlsx: unavailable footprint',
        expect.objectContaining({ response: 1, ruleName: 'bilan' }),
      )
    } finally {
      warning.mockRestore()
    }
  })
})
