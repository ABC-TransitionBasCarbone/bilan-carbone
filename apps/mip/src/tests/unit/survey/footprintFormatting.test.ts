import { formatFootprint } from '@/utils/footprint'
import fr from '@abc-transitionbascarbone/common/i18n/translations/fr/common.json'
import { describe, expect, it } from '@jest/globals'

describe('completion footprint formatting', () => {
  const translateUnit = (unit: 'K' | 'T') => fr.study.results.units[unit]
  it.each([
    [0, '0', 'kg'],
    [500, '500', 'kg'],
    [999, '999', 'kg'],
    [999.9, '1 000', 'kg'],
    [1000, '1', 't'],
    [1500, '1,5', 't'],
  ])('formats %s kg with the correct value and unit', (valueKg, value, unit) => {
    expect(formatFootprint(valueKg, translateUnit)).toEqual({
      value,
      unit: `${unit}CO₂e`,
      label: `${value} ${unit}CO₂e`,
    })
  })

  it('uses the supplied unit labels', () => {
    expect(formatFootprint(1000, () => 'custom unit')).toEqual({
      value: '1',
      unit: 'custom unit',
      label: '1 custom unit',
    })
  })
})
