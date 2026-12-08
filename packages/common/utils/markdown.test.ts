import { parseMarkdownLinks } from '@abc-transitionbascarbone/common/utils/markdown'
import { describe, expect, it } from '@jest/globals'

describe('parseMarkdownLinks', () => {
  it('splits a description into text and link segments', () => {
    expect(parseMarkdownLinks("C'est sur [SNCF Connect](https://www.sncf-connect.com/) !")).toEqual([
      { type: 'text', content: "C'est sur " },
      { type: 'link', content: 'SNCF Connect', href: 'https://www.sncf-connect.com/' },
      { type: 'text', content: ' !' },
    ])
  })

  it('returns a single text segment when there is no link', () => {
    expect(parseMarkdownLinks('Pas de lien ici')).toEqual([{ type: 'text', content: 'Pas de lien ici' }])
  })
})
