import { splitInformationDescription } from '@/components/survey/completion/InformationDescription'
import { describe, expect, it } from '@jest/globals'

describe('splitInformationDescription', () => {
  it('preserves text around a link', () => {
    expect(splitInformationDescription("C'est sur [SNCF Connect](https://www.sncf-connect.com/) !")).toEqual([
      "C'est sur ",
      'SNCF Connect',
      'https://www.sncf-connect.com/',
      ' !',
    ])
  })

  it('preserves plain text and empty or unsafe links', () => {
    const text = 'Voir [ici]() ou [lien](javascript:alert)'
    expect(splitInformationDescription(text)).toEqual([text])
    expect(splitInformationDescription('Pas de lien ici')).toEqual(['Pas de lien ici'])
  })

  it('splits adjacent links', () => {
    expect(splitInformationDescription('[A](http://example.com)[B](https://example.com)')).toEqual([
      '',
      'A',
      'http://example.com',
      '',
      'B',
      'https://example.com',
      '',
    ])
  })
})
