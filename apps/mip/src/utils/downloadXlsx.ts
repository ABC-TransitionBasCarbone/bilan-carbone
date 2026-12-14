import { CATEGORY_COLORS } from '@/constants/style'
import { downloadFile } from '@abc-transitionbascarbone/common/utils/download'

export const getSurveyCategoryColors = (): Record<string, string> => {
  const styles = getComputedStyle(document.documentElement)
  return Object.fromEntries(
    Object.entries(CATEGORY_COLORS).map(([category, color]) => [
      category,
      styles.getPropertyValue(color.slice(4, -1)).trim(),
    ]),
  )
}

export const decodeXlsxContent = (base64Content: string): ArrayBuffer =>
  Uint8Array.from(atob(base64Content), (character) => character.charCodeAt(0)).buffer

export const downloadXlsx = (fileName: string, base64Content: string): void =>
  downloadFile([decodeXlsxContent(base64Content)], fileName, 'xlsx')
