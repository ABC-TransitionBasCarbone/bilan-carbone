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

    it.each([
      ['Atelier de prod', 'Atelier de production'],
      ['Atelier de production', 'Atelier de prod'],
    ])('matches names included after removing spaces: %s to %s', (name, candidateName) => {
      const candidates = [{ name: candidateName }]
      expect(matchImportName(name, candidates)).toEqual({ status: 'matched', item: candidates[0] })
    })

    it('does not use fuzzy word matching for partial inclusion', () => {
      expect(matchImportName('Atlier de prod', [{ name: 'Atelier de production' }])).toEqual({ status: 'notFound' })
      expect(matchImportName('Ateliers de production', [{ name: 'Atelier de prod' }])).toEqual({ status: 'notFound' })
    })

    it('returns ambiguous when partial names match multiple candidates', () => {
      expect(
        matchImportName('Atelier de prod', [{ name: 'Atelier de production' }, { name: 'Atelier de produits' }]),
      ).toEqual({ status: 'ambiguous' })
    })

    it('does not partially match different numeric identifiers', () => {
      expect(matchImportName('Site 1', [{ name: 'Site 2' }])).toEqual({ status: 'notFound' })
    })
  })
})
