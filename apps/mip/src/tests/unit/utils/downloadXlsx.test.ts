import { decodeXlsxContent, getSurveyCategoryColors } from '@/utils/downloadXlsx'
import { buildSurveyResponsesXlsx } from '@/utils/surveyXlsx'
import { describe, expect, it } from '@jest/globals'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as XLSX from 'xlsx'

describe('decodeXlsxContent', () => {
  it('decodes base64 data into the original workbook bytes', () => {
    const bytes = Uint8Array.from([0, 255, 42])

    expect(new Uint8Array(decodeXlsxContent(btoa(String.fromCharCode(...bytes))))).toEqual(bytes)
  })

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
        const workbook = XLSX.read(content, { type: 'base64', cellStyles: true })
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
      }
    })
  })
})
