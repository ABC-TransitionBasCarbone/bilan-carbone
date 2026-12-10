import { describe, expect, it } from '@jest/globals'
import { getTrajectoryReductionRates } from './trajectory'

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
