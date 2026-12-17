import { parse } from 'csv-parse/sync'
import ExcelJS from 'exceljs'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { ImportEmissionFactor, numberColumns, validStatuses } from './import'

const xlsxNumberFields = [...numberColumns, 'Incertitude'] as string[]

const parseNumber = (value: unknown): number => {
  if (typeof value === 'number') {
    return value
  }
  if (typeof value === 'string') {
    return Number(value.replace(',', '.'))
  }
  return 0
}

const detectCsvDelimiter = (content: string): string => {
  const counts = new Map([
    [';', 0],
    [',', 0],
    ['\t', 0],
    ['|', 0],
  ])
  let quoted = false
  for (let index = 0; index < content.length; index++) {
    const character = content[index]
    if (character === '"') {
      if (quoted && content[index + 1] === '"') {
        index++
      } else {
        quoted = !quoted
      }
    } else if (!quoted && (character === '\r' || character === '\n')) {
      break
    } else if (!quoted) {
      const count = counts.get(character)
      if (count !== undefined) {
        counts.set(character, count + 1)
      }
    }
  }
  return [...counts].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0]
}

const getCellValue = (cell: ExcelJS.CellValue, date1904: boolean): string | number | boolean | undefined => {
  if (cell == null) {
    return undefined
  }
  if (typeof cell === 'string' || typeof cell === 'number' || typeof cell === 'boolean') {
    return cell
  }
  if (cell instanceof Date) {
    return (cell.getTime() - Date.UTC(1899, 11, 30)) / 86400000 - (date1904 ? 1462 : 0)
  }
  if ('formula' in cell || 'sharedFormula' in cell) {
    return getCellValue(cell.result ?? null, date1904)
  }
  if ('richText' in cell) {
    return cell.richText.map(({ text }) => text).join('')
  }
  if ('text' in cell) {
    return cell.text
  }
  if ('error' in cell) {
    return undefined
  }
  throw new Error('Unsupported spreadsheet cell value')
}

export const parseEmissionFactorFile = async (file: string): Promise<ImportEmissionFactor[]> => {
  let rows: (string | number | boolean | undefined)[][]
  if (extname(file).toLowerCase() === '.csv') {
    const content = await readFile(file, 'utf8')
    const separatorHint = content.match(/^\uFEFF?sep=(.)\r?\n/i)
    const csv = separatorHint ? content.slice(separatorHint[0].length) : content
    rows = parse(csv, {
      bom: true,
      delimiter: separatorHint?.[1] ?? detectCsvDelimiter(csv),
      relax_column_count: true,
      skip_empty_lines: true,
    })
  } else {
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.readFile(file)
    const sheet = workbook.worksheets[0]
    if (!sheet) {
      throw new Error('Missing worksheet in emission factor file')
    }
    rows = Array.from({ length: sheet.rowCount }, (_, row) =>
      Array.from({ length: sheet.columnCount }, (_, column) =>
        getCellValue(sheet.getCell(row + 1, column + 1).value, Boolean(workbook.properties.date1904)),
      ),
    )
  }

  const firstRow = rows.findIndex((row) => row.some((value) => value !== undefined && value !== ''))
  const [headers, ...data] = firstRow < 0 ? [] : rows.slice(firstRow)
  if (!headers) {
    return []
  }
  const usedHeaders = new Set<string>()
  const keys = headers.map((header) => {
    const name = header === undefined || header === '' ? '__EMPTY' : String(header)
    let unique = name
    for (let suffix = 1; usedHeaders.has(unique); suffix++) {
      unique = `${name}_${suffix}`
    }
    usedHeaders.add(unique)
    return unique
  })
  return data
    .map((values) =>
      Object.fromEntries(keys.flatMap((key, index) => (values[index] === undefined ? [] : [[key, values[index]]]))),
    )
    .map((row) => {
      const normalizedRow: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(row)) {
        const normalizedKey = key.trim().replaceAll(' ', '_')
        normalizedRow[normalizedKey] =
          value === '' ? undefined : normalizedKey === "Identifiant_de_l'élément" ? String(value) : value
      }
      return normalizedRow
    })
    .filter((row) => {
      const status = row["Statut_de_l'élément"] as string | undefined
      return status && validStatuses.includes(status)
    })
    .map((row) => {
      for (const field of xlsxNumberFields) {
        if (row[field] !== undefined) {
          row[field] = parseNumber(row[field])
        }
      }
      return row as unknown as ImportEmissionFactor
    })
}
