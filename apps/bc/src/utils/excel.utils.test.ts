import { parseExcelSheet, parseWorkbook } from '@/utils/excel.utils'
import { buildXlsx } from '@abc-transitionbascarbone/common/utils/xlsx'
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as XLSX from 'xlsx'

describe('parseWorkbook', () => {
  it.each(['xlsx', 'biff8'] as const)('reads %s worksheets with raw values and blank rows', (bookType) => {
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([['Name', 'Date', 'Value'], ['Énergie', 46277, 2.5], [], ['Next', 0, '']]),
      'Sessions',
    )
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Header'], ['Other']]), 'Other')

    const content: Buffer = XLSX.write(workbook, { type: 'buffer', bookType })
    const sheets = parseWorkbook(content)

    expect(sheets.map(({ name }) => name)).toEqual(['Sessions', 'Other'])
    expect(sheets[0].data).toEqual([['Name', 'Date', 'Value'], ['Énergie', 46277, 2.5], [], ['Next', 0, '']])
    expect(sheets[1].data).toEqual([['Header'], ['Other']])
  })

  it('preserves the order of worksheets with numeric names', () => {
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Newest']]), '2026')
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Previous']]), '2025')
    const content: Buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })

    expect(parseWorkbook(content).map(({ name }) => name)).toEqual(['2026', '2025'])
  })

  it('keeps CSV values as text, including decimal commas and leading zeros', () => {
    const content = Buffer.from('Nom;Valeur\n0001;128,5\n', 'utf8')

    expect(parseWorkbook(content)[0].data).toEqual([
      ['Nom', 'Valeur'],
      ['0001', '128,5'],
    ])
  })

  it('reads a CSV file path with the same values as its buffer', () => {
    const directory = mkdtempSync(join(tmpdir(), 'excel-utils-'))
    const path = join(directory, 'workbook.csv')
    const content = Buffer.from('Nom;Valeur\n0001;128,5\n', 'utf8')

    try {
      writeFileSync(path, content)

      expect(parseWorkbook(path)[0].data).toEqual(parseWorkbook(content)[0].data)
    } finally {
      unlinkSync(path)
      rmdirSync(directory)
    }
  })
})

describe('parseExcelSheet', () => {
  it('uses the first sheet and skips blank or ignored rows', () => {
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([['Introduction'], ['Name', 'Ignored'], ['', 'value'], ['Énergie', 'value']]),
      'First',
    )
    const content: Buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })

    expect(parseExcelSheet(content, { firstHeader: 'Name', ignoredColumns: [1] })).toEqual({
      success: true,
      headerRowIndex: 1,
      dataRows: [['Énergie', 'value']],
    })
  })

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
