import { CATEGORY_COLORS } from '@/constants/style'
import { createEmptyCategories } from '@/utils/survey'
import { buildSurveyResponsesXlsx } from '@/utils/surveyXlsx'
import { describe, expect, it } from '@jest/globals'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as XLSX from 'xlsx'

describe('survey XLSX category colors', () => {
  it('generates CSS variables for every category token', () => {
    const style = document.createElement('style')
    style.textContent = readFileSync(resolve('src/css/category-colors.generated.css'), 'utf8')
    document.head.append(style)

    try {
      const styles = getComputedStyle(document.documentElement)
      for (const [category, color] of Object.entries(CATEGORY_COLORS)) {
        expect(styles.getPropertyValue(`--mip-category-${category}`).trim()).toBe(color)
      }
    } finally {
      style.remove()
    }
  })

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
    const cssVariable = createEmptyCategories(['transport'])[0].color.slice(4, -1)
    const style = document.createElement('style')
    style.textContent = readFileSync(resolve('src/css/category-colors.generated.css'), 'utf8')
    document.head.append(style)
    try {
      const dashboardColor = getComputedStyle(document.documentElement).getPropertyValue(cssVariable).trim()
      expect(sheet[address].s.fgColor.rgb).toBe(dashboardColor.slice(1).toUpperCase())
    } finally {
      style.remove()
    }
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
      ['DT . voiture', 'C6D7FB'],
      ['transport . train', 'C3C3D5'],
    ]) {
      expect(headers).toContain(name)
      const address = XLSX.utils.encode_cell({ c: headers.indexOf(name), r: 0 })
      expect(sheet[address].s.fgColor.rgb).toBe(color)
    }
  })
})
