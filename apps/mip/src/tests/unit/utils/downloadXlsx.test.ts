import { decodeXlsxContent } from '@/utils/downloadXlsx'
import { describe, expect, it } from '@jest/globals'

describe('decodeXlsxContent', () => {
  it('decodes base64 data into the original workbook bytes', () => {
    const bytes = Uint8Array.from([0, 255, 42])

    expect(new Uint8Array(decodeXlsxContent(btoa(String.fromCharCode(...bytes))))).toEqual(bytes)
  })
})
