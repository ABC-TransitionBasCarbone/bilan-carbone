import ExcelJS from 'exceljs'

export type Merge = {
  s: { c: number; r: number }
  e: { c: number; r: number }
}

export type XlsxCellValue = string | number | boolean | null

export type XlsxMergeRange = {
  startRow: number
  startColumn: number
  endRow: number
  endColumn: number
}

export type XlsxWorksheet = {
  name: string
  rows: XlsxCellValue[][]
  columnWidths?: (number | undefined)[]
  merges?: XlsxMergeRange[]
  configureWorksheet?: (worksheet: ExcelJS.Worksheet) => void
}

export const buildXlsx = async (worksheets: XlsxWorksheet[]): Promise<ArrayBuffer> => {
  const workbook = new ExcelJS.Workbook()

  for (const { name, rows, columnWidths, merges, configureWorksheet } of worksheets) {
    const worksheet = workbook.addWorksheet(name.slice(0, 31))
    worksheet.addRows(rows)

    columnWidths?.forEach((width, index) => {
      if (width !== undefined) {
        worksheet.getColumn(index + 1).width = width
      }
    })

    merges?.forEach(({ startRow, startColumn, endRow, endColumn }) => {
      worksheet.mergeCells(startRow + 1, startColumn + 1, endRow + 1, endColumn + 1)
    })

    configureWorksheet?.(worksheet)
  }

  const output = await workbook.xlsx.writeBuffer()
  return new Uint8Array(output).buffer
}
