'use server'

import { withServerResponse } from '@/utils/serverResponse'
import { Document } from '@abc-transitionbascarbone/common/db'
import { buildXlsx, type Merge } from '@abc-transitionbascarbone/common/utils/xlsx'
import { canAccessFlowFromStudy } from '../permissions/study'
import { getFileUrlFromBucket } from '../serverFunctions/scaleway'

type ExportSheet = {
  name: string
  data: (string | number)[][]
  options: {
    '!cols'?: { wch?: number }[]
    '!merges'?: Merge[]
  }
}

export const getDocumentUrl = async (document: Document, studyId: string) =>
  withServerResponse('getDocumentUrl', async () => {
    if (!(await canAccessFlowFromStudy(document.id, studyId))) {
      return ''
    }
    const res = await getFileUrlFromBucket(document.bucketKey)
    return res.success ? res.data : ''
  })

export const prepareExcel = async (sheets: ExportSheet[]) =>
  buildXlsx(
    sheets.map(({ name, data, options }) => ({
      name,
      rows: data,
      columnWidths: options['!cols']?.map(({ wch }) => wch),
      merges: options['!merges']?.map(({ s, e }) => ({
        startRow: s.r,
        startColumn: s.c,
        endRow: e.r,
        endColumn: e.c,
      })),
    })),
  )
