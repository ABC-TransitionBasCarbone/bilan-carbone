import { getQuestionDescription } from '@/components/survey/SurveyQuestionList'
import { formatInformationDescription } from '@/components/survey/completion/InformationDescription'
import { createMipEngineWithoutDefaults } from '@/lib/publicodes/mip-engine'
import mipModel from '@/lib/publicodes/mip-model-seed'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { createTranslator } from 'next-intl'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const renderDescription = (description: string) => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(
    createElement('div', null, formatInformationDescription(description, 'test.rule', 'fr')),
  )
  container.querySelectorAll('style').forEach((style) => style.remove())
  return container
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('formatInformationDescription', () => {
  it('leaves non-link question descriptions to the existing translation fallback', () => {
    const engine = createMipEngineWithoutDefaults(mipModel)

    expect(getQuestionDescription(engine, 'transport . voiture . boulot . distance . km aller', 'fr')).toBeUndefined()
  })

  it('renders rich text while preserving apostrophes and braces', () => {
    const result = renderDescription("L'<b>action {utile}{}</b> et c'est tout.")

    expect(result.textContent).toBe("L'action {utile}{} et c'est tout.")
    expect(result.querySelector('.bold')?.textContent).toBe('action {utile}{}')
  })

  it('renders inline URLs while preserving rich text inside links', () => {
    const result = renderDescription(
      'Voir <link href="https://example.com/report"><b>rapport</b></link> et <link href="https://example.com/guide">guide</link>.',
    )
    const links = [...result.querySelectorAll('a')]

    expect(result.textContent).toBe('Voir rapport et guide.')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://example.com/report',
      'https://example.com/guide',
    ])
    expect(links[0].querySelector('.bold')?.textContent).toBe('rapport')
  })

  it('uses the URL as the visible label when an inline link has no text', () => {
    const url = 'https://example.com/report'
    const result = renderDescription(`<link href="${url}"></link>`)

    expect(result.textContent).toBe(url)
    expect(result.querySelector('a')?.getAttribute('href')).toBe(url)
  })

  it('preserves plain text and unsupported Markdown links', () => {
    const text = 'Voir [ici]() ou [lien](javascript:alert)'
    expect(renderDescription(text).textContent).toBe(text)
  })

  it('keeps inline-link labels readable without rendering unsafe URLs', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const result = renderDescription('<link href="javascript:alert(1)">le rapport</link>')

    expect(result.textContent).toBe('le rapport')
    expect(result.querySelector('a')).toBeNull()
    expect(error).toHaveBeenCalledWith(
      'InformationDescription: invalid model content',
      expect.objectContaining({ ruleKey: 'test.rule' }),
    )
  })

  it('keeps valid inline links when another URL is unsafe', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const result = renderDescription(
      '<link href="javascript:alert(1)">premier</link> et <link href="https://example.com/second">second</link>',
    )

    expect(result.textContent).toBe('premier et second')
    expect(result.querySelector('a')?.getAttribute('href')).toBe('https://example.com/second')
  })

  it.each([
    ['legacy link syntax', '<link>texte</link>'],
    ['nested links', '<link href="https://example.com">un <link href="https://example.org">deux</link></link>'],
    ['malformed inline-link attributes', "<link href='https://example.com'>texte</link>"],
    ['an unknown tag', '<inconnu>texte</inconnu>'],
    ['malformed rich text', '<b>texte'],
  ])('reports %s and preserves the original description', (_case, description) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const result = renderDescription(description)
    expect(result.textContent).toBe(description)
    expect(result.querySelector('a')).toBeNull()
    expect(error).toHaveBeenCalled()
  })

  it.each(['DT . voiture . thermique . carburant', 'transport . voiture . thermique . carburant'] as const)(
    'renders both inline fuel question links from %s',
    (key) => {
      const engine = createMipEngineWithoutDefaults(mipModel)
      const result = document.createElement('div')
      result.innerHTML = renderToStaticMarkup(createElement('div', null, getQuestionDescription(engine, key, 'fr')))

      expect([...result.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
        'https://www.francetvinfo.fr/economie/automobile/essence/les-carburants-changent-de-nom-a-la-pompe-voici-comment-vous-y-retrouver_2967013.html',
        'https://www.ecologie.gouv.fr/carburants-et-combustibles-autorises-en-france',
      ])
      expect(result.textContent).toContain('cet article pédagogique')
      expect(result.textContent).toContain('Cet article')
    },
  )
})

describe('customRich FAQ links', () => {
  it.each(['link', 'faq'])('renders the %s tag with the FAQ URL', (tag) => {
    const t = createTranslator({
      locale: 'fr',
      messages: { description: `<${tag}>FAQ</${tag}>`, links: { faqUrl: 'https://example.com/faq' } },
    })
    const container = document.createElement('div')
    container.innerHTML = renderToStaticMarkup(createElement('div', null, customRich(t, 'description')))
    const link = container.querySelector('a')

    expect(link?.getAttribute('href')).toBe('https://example.com/faq')
    expect(link?.className).toBe('font-inherit')
    expect(link?.target).toBe('_blank')
    expect(link?.rel).toBe('noreferrer noopener')
    expect(link?.textContent).toBe('FAQ')
  })

  it('renders the label without a link when the FAQ URL is unavailable', () => {
    const t = createTranslator({ locale: 'fr', messages: { description: '<link>FAQ</link>' } })
    const container = document.createElement('div')
    container.innerHTML = renderToStaticMarkup(createElement('div', null, customRich(t, 'description')))

    expect(container.textContent).toBe('FAQ')
    expect(container.querySelector('a')).toBeNull()
  })
})
