import { getRangeLabelAlignment } from '@/components/survey/completion/rangeLabel'
import { describe, expect, it } from '@jest/globals'

describe('getRangeLabelAlignment', () => {
  it('keeps the label within the track at either end', () => {
    expect(getRangeLabelAlignment(10, 100, 40)).toBe('start')
    expect(getRangeLabelAlignment(90, 100, 40)).toBe('end')
  })

  it('centers labels that fit around the marker or exceed the track', () => {
    expect(getRangeLabelAlignment(50, 100, 40)).toBe('center')
    expect(getRangeLabelAlignment(50, 100, 100)).toBe('center')
    expect(getRangeLabelAlignment(0, 0, 20)).toBe('center')
  })
})
