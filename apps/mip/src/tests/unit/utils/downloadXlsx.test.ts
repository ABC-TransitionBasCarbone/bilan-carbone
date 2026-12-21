<<<<<<< HEAD
import { getSurveyCategoryColors } from '@/utils/downloadXlsx'
import { buildSurveyResponsesXlsx } from '@/utils/surveyXlsx'
import { describe, expect, it } from '@jest/globals'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as XLSX from 'xlsx'

describe('getSurveyCategoryColors', () => {
  it('reads the current category and fallback colors from CSS', () => {
    document.documentElement.style.setProperty('--mip-category-transport', '#abcdef')
    document.documentElement.style.setProperty('--primary-600', '#123456')
    try {
      expect(getSurveyCategoryColors()).toMatchObject({ transport: '#abcdef', total: '#123456' })
    } finally {
      document.documentElement.style.removeProperty('--mip-category-transport')
      document.documentElement.style.removeProperty('--primary-600')
    }
  })

  it('exports commuting and professional travel with their distinct MIP theme colors', async () => {
    const style = document.createElement('style')
    style.textContent = readFileSync(resolve('../../packages/common/components/ui/css/style/colors.css'), 'utf8')
    document.head.append(style)

    try {
      const content = await buildSurveyResponsesXlsx(
        {
          bilan: { somme: ['DT', 'transport'] },
          DT: { somme: ['voiture'] },
          'DT . voiture': { valeur: 1 },
          transport: { somme: ['train'] },
          'transport . train': { valeur: 2 },
        },
        [],
        getSurveyCategoryColors(),
      )
      const workbook = XLSX.read(new Uint8Array(content), { type: 'array', cellStyles: true })
      const sheet = workbook.Sheets[workbook.SheetNames[0]]
      const headers = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 })[0]

      for (const [name, color] of [
        ['DT . voiture', '346FEF'],
        ['transport . train', '272768'],
      ]) {
        expect(headers).toContain(name)
        const address = XLSX.utils.encode_cell({ c: headers.indexOf(name), r: 0 })
        expect(sheet[address].s.fgColor.rgb).toBe(color)
      }
    } finally {
      style.remove()
=======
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
>>>>>>> origin/develop
    }
  })
})
