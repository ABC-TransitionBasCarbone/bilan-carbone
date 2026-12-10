import { describe, expect, it } from '@jest/globals'
import { extractReductionRatesFromObjectives, getTrajectoryReductionRates } from './trajectory'

describe('getTrajectoryReductionRates', () => {
  it('returns null when the model has no rates and reads valid rates when present', () => {
    expect(getTrajectoryReductionRates({}, 'trajectory')).toBeNull()
    expect(
      getTrajectoryReductionRates(
        { trajectory: { reductionRates: { rateTo2030: 0.03, rateTo2050: 0.02 } } },
        'trajectory',
      ),
    ).toEqual({ rateTo2030: 0.03, rateTo2050: 0.02 })
  })

  it('throws when model rates are incomplete or outside the supported range', () => {
    expect(() =>
      getTrajectoryReductionRates(
        { trajectory: { reductionRates: { rateTo2030: 1.1, rateTo2050: 0.02 } } },
        'trajectory',
      ),
    ).toThrow('trajectory.reductionRates must contain yearly rateTo2030 and rateTo2050 values between 0 and 1')
  })
})

describe('extractReductionRatesFromObjectives', () => {
  it('requires 2030 and 2050 objectives and includes the optional 2015 rate', () => {
    expect(extractReductionRatesFromObjectives([{ targetYear: 2030, reductionRate: 0.03 }])).toBeNull()
    expect(
      extractReductionRatesFromObjectives([
        { targetYear: 2030, reductionRate: 0.03 },
        { targetYear: 2050, reductionRate: 0.02 },
      ]),
    ).toStrictEqual({ rateTo2015: undefined, rateTo2030: 0.03, rateTo2050: 0.02 })
    expect(
      extractReductionRatesFromObjectives([
        { targetYear: 2015, reductionRate: 0.01 },
        { targetYear: 2030, reductionRate: 0.03 },
        { targetYear: 2050, reductionRate: 0.02 },
      ]),
    ).toEqual({ rateTo2015: 0.01, rateTo2030: 0.03, rateTo2050: 0.02 })
  })
})
