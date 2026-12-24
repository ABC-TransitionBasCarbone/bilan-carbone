import { getQuestionDescription } from '@/components/survey/SurveyQuestionList'
import { formatInformationDescription } from '@/components/survey/completion/InformationDescription'
import { createMipEngine, createMipEngineWithoutDefaults } from '@/lib/publicodes/mip-engine'
import mipModel from '@/lib/publicodes/mip-model-seed'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { createTranslator } from 'next-intl'
import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'

const renderDescription = (description: string, onSkip?: () => void) => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(
    createElement('div', null, formatInformationDescription(description, 'test.rule', 'fr', onSkip)),
  )
  container.querySelectorAll('style').forEach((style) => style.remove())
  return container
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('formatInformationDescription', () => {
  it('renders plain question descriptions and preserves apostrophes', () => {
    const engine = createMipEngine({
      question: { question: 'Question ?', description: "L'exemple d'une description." },
    })
    const result = renderToStaticMarkup(createElement('div', null, getQuestionDescription(engine, 'question', 'fr')))

    expect(result).toContain('L&#x27;exemple d&#x27;une description.')
  })

  it('renders rich text while preserving apostrophes and braces', () => {
    const result = renderDescription("L'<b>action {utile}{}</b> et c'est tout.")

    expect(result.textContent).toBe("L'action {utile}{} et c'est tout.")
    expect(result.querySelector('.bold')?.textContent).toBe('action {utile}{}')
  })

  it('turns the skip tag into a button', () => {
    const onSkip = jest.fn()
    const result = renderDescription('Si vous ne savez pas, cliquez sur <skip>Passer la question</skip>.', onSkip)
    const skipButton = result.querySelector('[data-testid="survey-skip-question"]')

    expect(skipButton?.textContent).toBe('Passer la question')
    expect(skipButton?.className).toContain('skipQuestion')
  })

  it.each([
    'DT . voiture . notif utilisateur jnsp',
    'DT . voiture . thermique . consommation aux 100',
    'DT . voiture . électrique . consommation aux 100',
    'transport . voiture . thermique . consommation aux 100',
    'transport . voiture . électrique . consommation aux 100',
  ] as const)('renders the skip action in %s', (ruleKey) => {
    const result = renderDescription(mipModel[ruleKey].description, jest.fn())

    expect(result.querySelector('button')?.textContent).toBe('Passer la question')
  })

  it('calls the skip action when a rich-text skip button is clicked', () => {
    const onSkip = jest.fn()
    const container = document.createElement('div')
    const root = createRoot(container)

    flushSync(() =>
      root.render(
        createElement('div', null, formatInformationDescription('<skip>Passer</skip>', 'test', 'fr', onSkip)),
      ),
    )
    container.querySelector('button')?.click()

    expect(onSkip).toHaveBeenCalledTimes(1)
    root.unmount()
  })

  it('keeps skip text italic when no skip action is available', () => {
    const result = renderDescription('<skip>Passer la question</skip>')

    expect(result.querySelector('button')).toBeNull()
    expect(result.querySelector('.italic')?.textContent).toBe('Passer la question')
  })

  it('renders explicit br tags and line breaks', () => {
    const result = renderDescription('Première ligne<br/>Deuxième ligne\nTroisième ligne<br></br>Dernière ligne')

    expect(result.querySelectorAll('br')).toHaveLength(3)
  })

  it('keeps rich formatting across line breaks', () => {
    const result = renderDescription('<b>Première\nDeuxième</b> <link href="https://example.com">un<br/>lien</link>')

    expect(result.querySelector('.bold')?.innerHTML).toBe('Première<br>Deuxième')
    expect(result.querySelector('a')?.innerHTML).toBe('un<br>lien')
  })

  it('renders the seed model question link and completion emphasis', () => {
    const question = renderDescription(mipModel['alimentation . de saison . consommation'].description)
    const completion = renderDescription(mipModel['DT . train déplacements domicile travail'].description)

    expect(question.querySelector('a')?.getAttribute('href')).toBe('https://mesfruitsetlegumesdesaison.fr')
    expect(completion.querySelector('.bold')?.textContent).toBe('Félicitations !')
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

  it('does not interpret Markdown as rich text', () => {
    const text = '_Passer la question_ : **important**, [lien](https://example.com).'
    const result = renderDescription(text, jest.fn())

    expect(result.textContent).toBe(text)
    expect(result.querySelector('button, a, .bold, .italic')).toBeNull()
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
