import { Import } from '@abc-transitionbascarbone/common/db/enums'
import { areCorrectionEmissionFactorVersionsCompatible, getSessionEndingToday } from './studyCorrectionSharing'

describe('areCorrectionEmissionFactorVersionsCompatible', () => {
  const baseVersion = { source: Import.BaseEmpreinte, importVersionId: 'base-version' }
  const aibVersion = { source: Import.AIB, importVersionId: 'aib-version' }

  it('accepts matching study versions even when other defaults are not used by the study', () => {
    expect(areCorrectionEmissionFactorVersionsCompatible([baseVersion], [baseVersion, aibVersion])).toBe(true)
  })

  it('rejects a different version or a missing default for a source in the study', () => {
    expect(
      areCorrectionEmissionFactorVersionsCompatible([{ ...baseVersion, importVersionId: 'other' }], [baseVersion]),
    ).toBe(false)
    expect(areCorrectionEmissionFactorVersionsCompatible([baseVersion, aibVersion], [baseVersion])).toBe(false)
  })

  it('rejects studies without versions or environments without configured defaults', () => {
    expect(areCorrectionEmissionFactorVersionsCompatible([], [baseVersion])).toBe(false)
    expect(areCorrectionEmissionFactorVersionsCompatible([baseVersion], [])).toBe(false)
  })
})

describe('getSessionEndingToday', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(2026, 9, 23, 12))
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('selects the first session ending today using the UTC calendar date', () => {
    const sessions = [
      { id: 'yesterday', endDate: new Date('2026-10-22T23:59:59.999Z') },
      { id: 'today', endDate: new Date('2026-10-23T23:59:59.999Z') },
      { id: 'also-today', endDate: new Date('2026-10-23T00:00:00.000Z') },
    ]

    expect(getSessionEndingToday(sessions)?.id).toBe('today')
  })

  it('does not select a session ending on another date', () => {
    const sessions = [
      { endDate: new Date('2026-10-22T23:59:59.999Z') },
      { endDate: new Date('2026-10-24T00:00:00.000Z') },
      { endDate: new Date('2025-10-23T23:59:59.999Z') },
    ]

    expect(getSessionEndingToday(sessions)).toBeUndefined()
    expect(getSessionEndingToday([])).toBeUndefined()
  })
})
