import { importNameDistance, matchImportName } from './import.utils'

describe('import.utils.ts', () => {
  describe('importNameDistance', () => {
    it.each([
      ['', '', 0, 0],
      ['', 'abc', 3, 3],
      ['abc', '', 3, 3],
      ['chat', 'chat', 0, 0],
      ['chat', 'chats', 1, 1],
      ['chats', 'chat', 1, 1],
      ['chat', 'chut', 1, 1],
      ['chat', 'chta', 1, 1],
      ['maison', 'miasno', 2, 2],
    ])('returns the distance between %s and %s with a limit of %i', (first, second, limit, expected) => {
      expect(importNameDistance(first, second, limit)).toBe(expected)
    })

    it('returns a distance above the limit when the names differ too much', () => {
      expect(importNameDistance('chat', 'chien', 1)).toBeGreaterThan(1)
    })

    it('returns Infinity when the length difference exceeds the limit', () => {
      expect(importNameDistance('chat', 'chats', 0)).toBe(Infinity)
    })
  })

  describe('matchImportName', () => {
    it('prefers exact matches over normalized matches', () => {
      const candidates = [{ name: 'école' }, { name: 'ecole' }]
      expect(matchImportName('ecole', candidates)).toEqual({ status: 'matched', item: candidates[1] })
    })

    it('prefers normalized matches over close matches', () => {
      const candidates = [{ name: 'ecoles' }, { name: 'école' }]
      expect(matchImportName('ecole', candidates)).toEqual({ status: 'matched', item: candidates[1] })
    })

    it('returns ambiguous for multiple exact matches', () => {
      expect(matchImportName('ecole', [{ name: 'ecole' }, { name: 'Ecole' }])).toEqual({ status: 'ambiguous' })
    })

    it('returns ambiguous for close matches even when one is closer', () => {
      expect(matchImportName('abcdefghij', [{ name: 'abcxefghij' }, { name: 'abcyefghiz' }])).toEqual({
        status: 'ambiguous',
      })
    })
  })
})
