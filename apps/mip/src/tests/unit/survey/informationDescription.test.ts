import { getQuestionDescription } from '@/components/survey/SurveyQuestionList'
import { formatInformationDescription } from '@/components/survey/completion/InformationDescription'
import { createMipEngineWithoutDefaults } from '@/lib/publicodes/mip-engine'
import mipModel from '@/lib/publicodes/mip-model-seed'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { createTranslator } from 'next-intl'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const renderDescription = (description: string, links?: string[]) => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(
    createElement('div', null, formatInformationDescription(description, links, 'test.rule', 'fr')),
  )
  container.querySelectorAll('style').forEach((style) => style.remove())
  return container
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('formatInformationDescription', () => {
  it('renders rich text while preserving apostrophes and braces', () => {
    const result = renderDescription("L'<b>action {utile}{}</b> et c'est tout.")

    expect(result.textContent).toBe("L'action {utile}{} et c'est tout.")
    expect(result.querySelector('.bold')?.textContent).toBe('action {utile}{}')
  })

  it('associates rich links with URLs in order', () => {
    const result = renderDescription('Voir <b><link><b>rapport</b></link></b> et <link>guide</link>.', [
      'https://example.com/report',
      'https://example.com/guide',
    ])
    const links = [...result.querySelectorAll('a')]

    expect(result.textContent).toBe('Voir rapport et guide.')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://example.com/report',
      'https://example.com/guide',
    ])
    expect(links.every((link) => link.target === '_blank' && link.rel === 'noreferrer noopener')).toBe(true)
    expect(links.every((link) => link.classList.contains('MuiLink-root'))).toBe(true)
    expect(links[0].querySelector('.bold')?.textContent).toBe('rapport')
    expect(links[0].closest('.bold')?.textContent).toBe('rapport')
  })

  it('preserves plain text and unsupported Markdown links', () => {
    const text = 'Voir [ici]() ou [lien](javascript:alert)'
    expect(renderDescription(text).textContent).toBe(text)
  })

  it('keeps invalid links readable without rendering unsafe URLs', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const result = renderDescription('Voir <link>le rapport</link>', ['javascript:alert(1)'])

    expect(result.textContent).toBe('Voir le rapport')
    expect(result.querySelector('a')).toBeNull()
    expect(error).toHaveBeenCalledWith(
      'InformationDescription: invalid model content',
      expect.objectContaining({ ruleKey: 'test.rule' }),
    )
  })

  it('keeps the order when an earlier URL is invalid', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const result = renderDescription('<link>premier</link> et <link>second</link>', [
      'javascript:alert(1)',
      'https://example.com/second',
    ])

    expect(result.textContent).toBe('premier et second')
    expect(result.querySelector('a')?.getAttribute('href')).toBe('https://example.com/second')
  })

  it.each([
    ['a missing URL', '<link>texte</link>', []],
    ['an extra URL', 'texte', ['https://example.com']],
    ['nested links', '<link>un <link>deux</link></link>', ['https://example.com']],
    ['an unknown tag', '<inconnu>texte</inconnu>', undefined],
    ['malformed rich text', '<b>texte', undefined],
  ])('reports %s and preserves the original description', (_case, description, links) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    expect(renderDescription(description, links).textContent).toBe(description)
    expect(error).toHaveBeenCalled()
  })

  it.each(['DT . voiture . thermique . carburant', 'transport . voiture . thermique . carburant'] as const)(
    'renders both fuel question links from %s',
    (key) => {
      const { liens } = mipModel[key]
      const engine = createMipEngineWithoutDefaults(mipModel)
      const result = document.createElement('div')
      result.innerHTML = renderToStaticMarkup(createElement('div', null, getQuestionDescription(engine, key, 'fr')))

      expect([...result.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual(liens)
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
