import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { describe, expect, it } from '@jest/globals'
import { createTranslator, NextIntlClientProvider } from 'next-intl'
import { renderToStaticMarkup } from 'react-dom/server'
import cut from './translations/fr/cut.json'

describe('translated links', () => {
  it('renders the COUNT signup FAQ and support destinations', () => {
    const t = createTranslator({ locale: 'fr', messages: { message: cut.signup['Not authorized'] } })
    const container = document.createElement('div')
    container.innerHTML = renderToStaticMarkup(
      <NextIntlClientProvider locale="fr" messages={{ links: { faqUrl: 'https://example.com/count-faq' } }}>
        {customRich(t, 'message', { supportUrl: 'mailto:count@example.com' }, Environment.CUT)}
      </NextIntlClientProvider>,
    )

    expect([...container.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      'https://example.com/count-faq',
      'mailto:count@example.com',
    ])
  })

  it('renders the four formatted COUNT feedback links', () => {
    const t = createTranslator({ locale: 'fr', messages: { message: cut.study.results.simplifiedFeedback } })
    const container = document.createElement('div')
    container.innerHTML = renderToStaticMarkup(
      <NextIntlClientProvider locale="fr" messages={{}}>
        {customRich(t, 'message', {
          questionnaireUrl: 'https://example.com/questionnaire',
          formationUrl: 'https://example.com/formation',
          contactEmailUrl: 'mailto:count@example.com',
          providerUrl: 'https://example.com/provider',
          linkTarget: '_blank',
          strong: (children) => <strong>{children}</strong>,
        })}
      </NextIntlClientProvider>,
    )

    const links = [...container.querySelectorAll('a')]
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://example.com/questionnaire',
      'https://example.com/formation',
      'mailto:count@example.com',
      'https://example.com/provider',
    ])
    expect(links.every((link) => link.target === '_blank' && link.querySelector('strong'))).toBe(true)
  })
})
