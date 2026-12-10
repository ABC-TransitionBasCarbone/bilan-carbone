import { getRangeLabelLeft } from '@/components/survey/completion/rangeLabel'
import { describe, expect, it } from '@jest/globals'

describe('getRangeLabelLeft', () => {
  it('clamps a wide label to the track instead of aligning it to the marker', () => {
    expect(getRangeLabelLeft(89, 200, 180)).toBe(0)
  })

  it('keeps labels centered around the marker when they fit', () => {
    expect(getRangeLabelLeft(50, 100, 40)).toBe(30)
  })

  it('clamps labels to either end of the track', () => {
    expect(getRangeLabelLeft(10, 100, 40)).toBe(0)
    expect(getRangeLabelLeft(90, 100, 40)).toBe(60)
  })

  it('returns a non-negative position when the label exceeds the track', () => {
    expect(getRangeLabelLeft(50, 100, 120)).toBe(0)
    expect(getRangeLabelLeft(0, 0, 20)).toBe(0)
  })
})
