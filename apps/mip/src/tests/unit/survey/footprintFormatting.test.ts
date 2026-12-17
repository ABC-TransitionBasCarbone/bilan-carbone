import { formatFootprint } from '@/utils/footprint'
import { describe, expect, it } from '@jest/globals'

describe('completion footprint formatting', () => {
  it.each([
    [0, '0', 'K'],
    [500, '500', 'K'],
    [999, '999', 'K'],
    [999.9, '1 000', 'K'],
    [1000, '1', 'T'],
    [1500, '1,5', 'T'],
  ])('formats %s kg with the correct value and unit key', (valueKg, value, unitKey) => {
    expect(formatFootprint(valueKg)).toEqual({
      value,
      unitKey,
    })
  })
})
