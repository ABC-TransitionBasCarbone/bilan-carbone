export const countTrue = <T>(items: T[], predicate: (item: T) => boolean): number => items.filter(predicate).length

export const numericValues = <T>(items: T[], accessor: (item: T) => number | null): number[] =>
  items.map(accessor).filter((value): value is number => value !== null)

export const formatNumber = (value?: number, dec = 0) =>
  (value || 0).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: dec })

export const toNumber = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }

  return null
}

export const safePercent = (part: number, total: number): number => {
  if (total <= 0) {
    return 0
  }

  return Math.round((part / total) * 100)
}

export const roundTo = (value: number, decimals: number): number => {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

export const roundAwayFromZeroTo = (value: number, decimals: number): number => {
  const factor = 10 ** decimals
  return (Math.sign(value) * Math.ceil(Math.abs(value) * factor)) / factor
}

export const average = (values: number[], decimals = 0): number => {
  if (values.length === 0) {
    return 0
  }

  const factor = 10 ** decimals
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * factor) / factor
}

export const getNumericNodeValue = (nodeValue: unknown): number => {
  return typeof nodeValue === 'number' && Number.isFinite(nodeValue) ? nodeValue : 0
}

export const getPositiveNodeValue = (nodeValue: unknown): number => {
  return typeof nodeValue === 'number' && Number.isFinite(nodeValue) ? Math.max(0, nodeValue) : 0
}
