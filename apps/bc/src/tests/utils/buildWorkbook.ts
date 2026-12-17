import xlsx from 'node-xlsx'

export const buildWorkbook = (rows: (string | number)[][]): Buffer => xlsx.build([{ name: 'Sheet1', data: rows }])
