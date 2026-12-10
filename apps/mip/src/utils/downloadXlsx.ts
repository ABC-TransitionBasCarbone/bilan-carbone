import { downloadFile } from '@abc-transitionbascarbone/common/utils/download'

export const decodeXlsxContent = (base64Content: string): ArrayBuffer =>
  Uint8Array.from(atob(base64Content), (character) => character.charCodeAt(0)).buffer

export const downloadXlsx = (fileName: string, base64Content: string): void =>
  downloadFile([decodeXlsxContent(base64Content)], fileName, 'xlsx')
