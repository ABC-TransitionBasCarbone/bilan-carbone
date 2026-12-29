import { describe, expect, it } from '@jest/globals'
import { getTrajectoryReductionRates, hasInvalidTrajectoryReductionRates } from './trajectory'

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

describe('hasInvalidTrajectoryReductionRates', () => {
  it('detects malformed custom rates without rejecting models that omit them', () => {
    expect(hasInvalidTrajectoryReductionRates({})).toBe(false)
    expect(hasInvalidTrajectoryReductionRates({ trajectory: { reductionRates: { rateTo2030: 0.1 } } })).toBe(true)
    expect(
      hasInvalidTrajectoryReductionRates({
        trajectory: { reductionRates: { rateTo2030: 0.1, rateTo2050: 1.1 } },
      }),
    ).toBe(true)
    expect(
      hasInvalidTrajectoryReductionRates({
        trajectory: { reductionRates: { rateTo2030: 0.1, rateTo2050: 0.02 } },
      }),
    ).toBe(false)
  })
})
