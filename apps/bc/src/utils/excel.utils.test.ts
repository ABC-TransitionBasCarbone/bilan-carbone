import { parseExcelSheet } from '@/utils/excel.utils'
import { buildXlsx } from '@abc-transitionbascarbone/common/utils/xlsx'
import { Buffer } from 'node:buffer'

describe('parseExcelSheet', () => {
  it('reads a workbook produced by the shared XLSX exporter', async () => {
    const content = await buildXlsx([
      {
        name: 'Export',
        rows: [
          ['Name', 'Value'],
          ['Énergie', 42],
        ],
      },
    ])

    expect(parseExcelSheet(Buffer.from(content))).toEqual({
      success: true,
      headerRowIndex: 0,
      dataRows: [['Énergie', 42]],
    })
  })
})
