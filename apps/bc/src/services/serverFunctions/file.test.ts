import * as XLSX from 'xlsx'
import { prepareExcel } from './file'

jest.mock('@/utils/serverResponse', () => ({ withServerResponse: jest.fn() }))
jest.mock('../permissions/study', () => ({ canAccessFlowFromStudy: jest.fn() }))
jest.mock('../serverFunctions/scaleway', () => ({ getFileUrlFromBucket: jest.fn() }))

describe('prepareExcel', () => {
  it('writes multiple worksheets with their data and options', async () => {
    const sheetName = 'A worksheet name longer than 31 characters'
    const content = await prepareExcel([
      {
        name: sheetName,
        data: [
          ['Name', ''],
          ['Énergie', 2.5],
        ],
        options: { '!merges': [{ startRow: 0, startColumn: 0, endRow: 0, endColumn: 1 }] },
      },
      { name: 'Other', data: [['Header'], ['Value']], options: {} },
    ])
    const workbook = XLSX.read(Buffer.from(content), { type: 'buffer' })

    expect(workbook.SheetNames).toEqual([sheetName.slice(0, 31), 'Other'])
    expect(XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 })).toEqual([
      ['Name'],
      ['Énergie', 2.5],
    ])
    expect(workbook.Sheets[workbook.SheetNames[0]]['!merges']).toEqual([{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }])
  })
})
