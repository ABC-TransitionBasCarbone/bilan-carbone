import { buildCsv, sanitizeFileName, serializeSimpleCsvRecord } from '@abc-transitionbascarbone/common/utils/csv'
import { describe, expect, it } from '@jest/globals'

describe('shared CSV utilities', () => {
  it('escapes separators, quotes and line breaks in headers and values', () => {
    expect(buildCsv(['name;label', 'details'], [['a"b', 'one\r\ntwo']])).toBe(
      '"name;label";details\n"a""b";"one\r\ntwo"',
    )
    expect(buildCsv(['name'], [['a,b']], { separator: ',' })).toBe('name\n"a,b"')
  })

  it('preserves the legacy unescaped record format', () => {
    expect(serializeSimpleCsvRecord({ name: 'a;b', amount: 2 })).toBe('name;amount\na;b;2')
  })

  it('sanitizes full file names while keeping only the last dot', () => {
    expect(sanitizeFileName('  Rapport final.v2.PDF  ')).toBe('rapport-finalv2.pdf')
    expect(sanitizeFileName('Campagne"\r\n-reponses-utilisateurs.csv')).toBe('campagne--reponses-utilisateurs.csv')
    expect(sanitizeFileName('rapport.final')).toBe('rapport.final')
    expect(sanitizeFileName('rapport')).toBe('rapport')
    expect(sanitizeFileName('..rapport..pdf')).toBe('rapport.pdf')
  })
})
