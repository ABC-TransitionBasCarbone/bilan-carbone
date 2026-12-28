import { getStartOfUtcDay } from './time'

it('returns the beginning of the UTC day without modifying the input', () => {
  const date = new Date('2026-03-01T00:30:00+02:00')
  expect(getStartOfUtcDay(date).toISOString()).toBe('2026-02-28T00:00:00.000Z')
  expect(date.toISOString()).toBe('2026-02-28T22:30:00.000Z')
})

it('uses the current UTC day by default', () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-23T23:59:00Z'))
  expect(getStartOfUtcDay().toISOString()).toBe('2026-12-23T00:00:00.000Z')
  jest.useRealTimers()
})
