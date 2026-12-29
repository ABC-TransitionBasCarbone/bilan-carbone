import { formatMassKilograms } from '@abc-transitionbascarbone/common/publicodes/form'
import { describe, expect, it } from '@jest/globals'

describe('MIP footprint formatting', () => {
  it.each([
    [0, '0 kg'],
    [500, '500 kg'],
    [999, '999 kg'],
    [999.9, '1 000 kg'],
    [1000, '1 t'],
    [1500, '1,5 t'],
  ])('formats %s kg for display', (valueKg, formattedValue) => {
    expect(formatMassKilograms(valueKg)).toBe(formattedValue)
  })
})
