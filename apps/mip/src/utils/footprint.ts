import { formatMassKilograms } from '@abc-transitionbascarbone/common/publicodes/form'

export const formatFootprint = (valueKg: number) => {
  const mass = formatMassKilograms(valueKg)
  const [value, massUnit] = mass.split(' ')

  return { value, unitKey: massUnit === 't' ? 'T' : 'K' }
}
