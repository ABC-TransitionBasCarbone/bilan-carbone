import { formatMassKilograms } from '@abc-transitionbascarbone/common/publicodes/form'

export const formatFootprint = (valueKg: number, translateUnit: (unit: 'K' | 'T') => string) => {
  const mass = formatMassKilograms(valueKg)
  const [value, massUnit] = mass.split(' ')
  const unit = translateUnit(massUnit === 't' ? 'T' : 'K')

  return { value, unit, label: `${value} ${unit}` }
}
