import { describe, expect, it } from '@jest/globals'
import { convertLegacyLinks, convertModelDescriptions } from '../../../scripts/convertLegacyLinks'

describe('convertLegacyLinks', () => {
  it('preserves labels and URLs in Markdown, including brackets and parentheses', () => {
    const message = 'Voir <link href="https://example.com/a(b)">le [guide]</link>.'

    expect(convertLegacyLinks(message)).toBe('Voir [le \\[guide\\]](<https://example.com/a(b)>).')
  })

  it('rejects malformed or nested legacy links', () => {
    expect(() => convertLegacyLinks('<link href="https://example.com">unclosed')).toThrow()
    expect(() =>
      convertLegacyLinks('<link href="https://example.com"><link href="https://example.org">a</link></link>'),
    ).toThrow()
  })
})

describe('convertModelDescriptions', () => {
  it('migrates only descriptions and can be run again safely', () => {
    const model = {
      rule: {
        description: 'Voir <link href="https://example.com">le guide</link>.',
        title: 'Un titre',
      },
      other: [{ description: 'Texte sans lien' }, null],
    }
    const converted = convertModelDescriptions(model)

    expect(converted).toEqual({
      rule: { description: 'Voir [le guide](<https://example.com>).', title: model.rule.title },
      other: model.other,
    })
    expect(convertModelDescriptions(converted)).toEqual(converted)
  })

  it('rejects legacy links outside descriptions instead of leaving them behind', () => {
    expect(() => convertModelDescriptions({ title: '<link href="https://example.com">titre</link>' })).toThrow()
  })
})
