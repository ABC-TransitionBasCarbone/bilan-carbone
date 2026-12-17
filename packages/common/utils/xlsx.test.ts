import { buildXlsx } from '@abc-transitionbascarbone/common/utils/xlsx'
import { describe, expect, it } from '@jest/globals'
import ExcelJS from 'exceljs'
import { Buffer } from 'node:buffer'

describe('buildXlsx', () => {
  it('builds worksheets with rows, widths, merges, and custom formatting', async () => {
    const content = await buildXlsx([
      {
        name: 'a'.repeat(32),
        rows: [
          ['Group', 'Value'],
          ['Answer', 42],
        ],
        columnWidths: [20, 10],
        merges: [{ startRow: 0, startColumn: 0, endRow: 0, endColumn: 1 }],
        configureWorksheet: (worksheet) => {
          worksheet.getCell('B2').font = { bold: true }
        },
      },
    ])
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(Buffer.from(content))
    const worksheet = workbook.worksheets[0]

    expect(worksheet.name).toBe('a'.repeat(31))
    expect(worksheet.getCell('A2').value).toBe('Answer')
    expect(worksheet.getCell('B2').value).toBe(42)
    expect(worksheet.getColumn(1).width).toBe(20)
    expect(worksheet.getCell('B1').isMerged).toBe(true)
    expect(worksheet.getCell('B2').font.bold).toBe(true)
  })
})
