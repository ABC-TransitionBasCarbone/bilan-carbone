import { CATEGORY_COLORS } from '@/constants/style'
import { buildSurveyResponsesXlsx } from '@/utils/surveyXlsx'
import { describe, expect, it } from '@jest/globals'
import ExcelJS from 'exceljs'

const getHeaderColor = async (content: ArrayBuffer, name: string): Promise<string | undefined> => {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(content)
  const sheet = workbook.getWorksheet('Reponses')
  if (!sheet) {
    throw new Error('Missing responses worksheet')
  }
  const column = sheet.getRow(1).values
  if (!Array.isArray(column)) {
    throw new Error('Missing workbook headers')
  }
  const index = column.indexOf(name)
  expect(index).toBeGreaterThan(0)
  const fill = sheet.getCell(1, index).fill
  return fill?.type === 'pattern' ? fill.fgColor?.argb : undefined
}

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

describe('survey XLSX category colors', () => {
  it('uses the dashboard category color for answer headers', async () => {
    const content = await buildSurveyResponsesXlsx(
      {
        bilan: { somme: ['transport'] },
        transport: { somme: ['train'] },
        'transport . train': { valeur: 'km * 2' },
        'transport . train . km': { question: 'Distance ?', 'par défaut': 0 },
      },
      [],
    )
    expect(await getHeaderColor(content, 'transport . train . km')).toBe(
      `FF${CATEGORY_COLORS.transport.slice(1).toUpperCase()}`,
    )
  })

  it('exports commuting and professional travel with distinct category colors', async () => {
    const content = await buildSurveyResponsesXlsx(
      {
        bilan: { somme: ['DT', 'transport'] },
        DT: { somme: ['voiture'] },
        'DT . voiture': { valeur: 1 },
        transport: { somme: ['train'] },
        'transport . train': { valeur: 2 },
      },
      [],
    )
    for (const [name, color] of [
      ['DT . voiture', getFootprintColor(CATEGORY_COLORS.DT)],
      ['transport . train', getFootprintColor(CATEGORY_COLORS.transport)],
    ]) {
      expect(await getHeaderColor(content, name)).toBe(`FF${color}`)
    }
  })
})
