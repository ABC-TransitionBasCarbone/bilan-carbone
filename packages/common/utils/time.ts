export const SEC = 1
export const MIN = 60 * SEC
export const HOUR = 60 * MIN
export const DAY = 24 * HOUR
export const WEEK = 7 * DAY
export const MONTH = 30 * DAY
export const YEAR = 12 * MONTH

export const TIME_IN_MS = 1000
const YEAR_REGEX = /^\d{4}$/

export const getStartOfUtcDay = (date: Date = new Date()) => {
  const start = new Date(date)
  start.setUTCHours(0, 0, 0, 0)
  return start
}

export const formatDateFr = (date: Date) => {
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export const getYearFromDateStr = (date: string) => {
  return new Date(date).getUTCFullYear()
}

export const yearToDate = (year: number): Date | null => {
  if (!YEAR_REGEX.test(String(year))) {
    return null
  }
  return new Date(year, 0, 1)
}
