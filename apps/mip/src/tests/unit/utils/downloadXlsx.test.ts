import { CATEGORY_COLORS } from '@/constants/style'
import { buildSurveyResponsesXlsx } from '@/utils/surveyXlsx'
import { describe, expect, it } from '@jest/globals'
import * as XLSX from 'xlsx'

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
    const workbook = XLSX.read(new Uint8Array(content), { type: 'array', cellStyles: true })
    const sheet = workbook.Sheets[workbook.SheetNames[0]]
    const headers = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 })[0]
    const column = headers.indexOf('transport . train . km')
    expect(column).toBeGreaterThanOrEqual(0)
    const address = XLSX.utils.encode_cell({ c: column, r: 0 })
    expect(sheet[address].s.fgColor.rgb).toBe(CATEGORY_COLORS.transport.slice(1).toUpperCase())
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
    const workbook = XLSX.read(new Uint8Array(content), { type: 'array', cellStyles: true })
    const sheet = workbook.Sheets[workbook.SheetNames[0]]
    const headers = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 })[0]

    for (const [name, color] of [
      ['DT . voiture', getFootprintColor(CATEGORY_COLORS.DT)],
      ['transport . train', getFootprintColor(CATEGORY_COLORS.transport)],
    ]) {
      expect(headers).toContain(name)
      const address = XLSX.utils.encode_cell({ c: headers.indexOf(name), r: 0 })
      expect(sheet[address].s.fgColor.rgb).toBe(color)
    }
  })
})
