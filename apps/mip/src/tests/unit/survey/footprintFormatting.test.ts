import { formatFootprint } from '@/utils/footprint'
import { describe, expect, it } from '@jest/globals'

describe('completion footprint formatting', () => {
  it.each([
    [0, '0', 'kg'],
    [500, '500', 'kg'],
    [999, '999', 'kg'],
    [999.9, '1 000', 'kg'],
    [1000, '1', 't'],
    [1500, '1,5', 't'],
  ])('formats %s kg with the correct value and unit', (valueKg, value, unit) => {
    expect(formatFootprint(valueKg)).toEqual({ value, unit: `${unit}CO₂e`, label: `${value} ${unit}CO₂e` })
  })
})
