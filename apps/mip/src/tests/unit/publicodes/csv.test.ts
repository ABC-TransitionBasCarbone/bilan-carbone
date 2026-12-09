import { buildCsv, serializeSimpleCsvRecord } from '@abc-transitionbascarbone/common/utils/csv'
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
})
