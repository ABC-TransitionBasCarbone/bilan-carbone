'use server'

import { withServerResponse } from '@/utils/serverResponse'
import { Document } from '@abc-transitionbascarbone/common/db'
import * as XLSX from 'xlsx'
import { canAccessFlowFromStudy } from '../permissions/study'
import { getFileUrlFromBucket } from '../serverFunctions/scaleway'

export const getDocumentUrl = async (document: Document, studyId: string) =>
  withServerResponse('getDocumentUrl', async () => {
    if (!(await canAccessFlowFromStudy(document.id, studyId))) {
      return ''
    }
    const res = await getFileUrlFromBucket(document.bucketKey)
    return res.success ? res.data : ''
  })

export const prepareExcel = async (
  data: {
    name: string
    data: (string | number)[][]
    options: object
  }[],
) => {
  const formattedData = data.map((d) => ({
    ...d,
    name: d.name.slice(0, 31),
  }))
  const workbook = XLSX.utils.book_new()
  for (const { name, data, options } of formattedData) {
    XLSX.utils.book_append_sheet(workbook, Object.assign(XLSX.utils.aoa_to_sheet(data), options), name)
  }
  const buffer: Buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })

  const arrayBuffer = new ArrayBuffer(buffer.length)
  const view = new Uint8Array(arrayBuffer)
  for (let i = 0; i < buffer.length; ++i) {
    view[i] = buffer[i]
  }
  return arrayBuffer
}
