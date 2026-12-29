import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { createTranslator, NextIntlClientProvider } from 'next-intl'
import { createElement, isValidElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { customRich, parseMarkdownLinks } from './customRich'

const renderRich = (
  message: string,
  locale?: string,
  params: Record<string, string | ((children: ReactNode) => ReactNode)> = {},
) => {
  const t = createTranslator({
    locale: 'en',
    messages: { description: message, links: { faqUrl: 'https://example.com/faq' } },
  })
  return renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale: locale ?? 'en',
      messages: { links: { faqUrl: 'https://example.com/faq', abcSiteUrl: 'https://example.com/abc' } },
      children: createElement('div', null, customRich(t, 'description', params, Environment.BC)),
    }),
  )
}

const renderWithLinks = (content: ReactNode, locale = 'en') =>
  renderToStaticMarkup(
    createElement(NextIntlClientProvider, {
      locale,
      messages: { links: { faqUrl: 'https://example.com/faq', abcSiteUrl: 'https://example.com/abc' } },
      children: createElement('div', null, content),
    }),
  )

afterEach(() => {
  jest.restoreAllMocks()
})

describe('customRich inline links', () => {
  it('uses the URL as the visible label when the link has no text', () => {
    const markup = renderRich('[](https://example.com/method)', 'en')
    const link = document.createElement('div')
    link.innerHTML = markup

    expect(link.querySelector('a')).toMatchObject({
      href: 'https://example.com/method',
      textContent: 'https://example.com/method',
      target: '_blank',
      rel: 'noreferrer noopener',
    })
  })

  it('resolves an interpolated URL and uses it as the label when empty', () => {
    const markup = renderRich('[]({documentationUrl})', 'en', {
      documentationUrl: 'https://example.com/method',
    })
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/method')
    expect(container.querySelector('a')?.textContent).toBe('https://example.com/method')
  })

  it('renders internal routes without opening a new tab', () => {
    const markup = renderRich('[My objectives]({objectivesUrl})', 'en', {
      objectivesUrl: '/etudes/123/trajectoires',
    })
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('/etudes/123/trajectoires')
    expect(container.querySelector('a')?.getAttribute('target')).toBeNull()
  })

  it('calls the internal navigation callback when a link is clicked', () => {
    const onClick = jest.fn()
    const parsed = parseMarkdownLinks(
      '[Organisation](<{organizationUrl}>)',
      'a',
      undefined,
      undefined,
      {
        organizationUrl: '/organisations/1/modifier',
      },
      onClick,
    )
    const link = parsed.tags.inlineLink0('Organisation')

    expect(isValidElement<{ onClick: () => void }>(link)).toBe(true)
    if (isValidElement<{ onClick: () => void }>(link)) {
      link.props.onClick()
    }
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('preserves explicitly requested new-tab behavior for internal and mailto links', () => {
    const markup = renderRich('[Pathways](<{trajectoryUrl}>) et [contact](<{contactEmailUrl}>)', 'en', {
      trajectoryUrl: '/etudes/1/trajectoires',
      contactEmailUrl: 'mailto:cut@example.com',
      linkTarget: '_blank',
    })
    const container = document.createElement('div')
    container.innerHTML = markup

    expect([...container.querySelectorAll('a')].map((link) => [link.target, link.rel])).toEqual([
      ['_blank', 'noreferrer noopener'],
      ['_blank', 'noreferrer noopener'],
    ])
  })

  it('keeps the translated label and nested rich formatting', () => {
    const markup = renderRich('Read [<b>the method</b>](https://example.com/method).', 'en')
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/method')
    expect(container.querySelector('.bold')?.textContent).toBe('the method')
  })

  it('keeps unsafe link labels readable without rendering anchors', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const markup = renderRich('[the method](javascript:alert(1))', 'en')
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.textContent).toBe('the method')
    expect(container.querySelector('a')).toBeNull()
    expect(console.error).toHaveBeenCalledWith(
      'customRich: invalid translated link',
      expect.objectContaining({ key: 'description', reason: 'invalid URL for inlineLink0' }),
    )
  })

  it('leaves incomplete Markdown links as text', () => {
    const message = '[unclosed](https://example.com'
    const container = document.createElement('div')
    container.innerHTML = renderRich(message, 'en')

    expect(container.textContent).toBe(message)
    expect(container.querySelector('a')).toBeNull()
  })

  it('renders escaped brackets in Markdown link labels', () => {
    const container = document.createElement('div')
    container.innerHTML = renderRich('[the \\[method\\]](https://example.com/method)', 'en')

    expect(container.querySelector('a')?.textContent).toBe('the [method]')
  })

  it('maps the semantic link tag to the FAQ URL', () => {
    const markup = renderRich('<link>FAQ</link>')
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/faq')
  })

  it('uses the FAQ URL as the label for an empty semantic link tag', () => {
    const markup = renderRich('<link></link>')
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/faq')
    expect(container.querySelector('a')?.textContent).toBe('https://example.com/faq')
  })

  it('renders mailto links without opening a new tab', () => {
    const markup = renderRich('[Contact support]({supportUrl})', 'en', {
      supportUrl: 'mailto:support@example.com',
    })
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('mailto:support@example.com')
    expect(container.querySelector('a')?.getAttribute('target')).toBeNull()
    expect(container.querySelector('a')?.textContent).toBe('Contact support')
  })

  it('resolves translated destinations and explicit support URLs together', () => {
    const t = createTranslator({
      locale: 'fr',
      messages: {
        description: '[FAQ](<{faqUrl}>), [ABC](<{abcSiteUrl}>) et [support](<{supportUrl}>).',
      },
    })
    const container = document.createElement('div')
    container.innerHTML = renderWithLinks(
      customRich(t, 'description', { supportUrl: 'mailto:cut@example.com' }, Environment.CUT),
      'fr',
    )

    expect([...container.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      'https://example.com/faq',
      'https://example.com/abc',
      'mailto:cut@example.com',
    ])
  })

  it('interpolates an email address used as a Markdown link label', () => {
    const markup = renderRich('[{supportEmail}](<{supportUrl}>)', 'en', {
      supportEmail: 'support@example.com',
      supportUrl: 'mailto:support@example.com',
    })
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.textContent).toBe('support@example.com')
    expect(container.querySelector('a')?.getAttribute('href')).toBe('mailto:support@example.com')
  })

  it('uses the current locale when an inline link has no explicit locale', () => {
    const t = createTranslator({
      locale: 'en',
      messages: { description: '[My team]({teamUrl})' },
    })
    const markup = renderToStaticMarkup(
      createElement(NextIntlClientProvider, {
        locale: 'en',
        messages: {},
        children: createElement('div', null, customRich(t, 'description', { teamUrl: '/equipe' })),
      }),
    )
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('/equipe')
  })

  it.each<[Environment, string | undefined]>([
    [Environment.BC, 'https://example.com/faq'],
    [Environment.CUT, undefined],
  ])('uses the positional environment for legacy links in %s', (env, expectedHref) => {
    const t = createTranslator({
      locale: 'fr',
      messages: { description: '<faq>FAQ</faq>', links: { faqUrl: 'https://example.com/faq' } },
    })
    const container = document.createElement('div')
    container.innerHTML = renderToStaticMarkup(createElement('div', null, customRich(t, 'description', {}, env)))

    expect(container.querySelector('a')?.getAttribute('href')).toBe(expectedHref)
    expect(container.textContent).toBe('FAQ')
  })

  it('uses the provider locale when rendering an inline link', () => {
    const markup = renderRich('[My team]({teamUrl})', 'fr', { teamUrl: '/equipe' })
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('/equipe')
  })

  it('resolves semantic FAQ tags for a namespaced message translator', () => {
    const t = createTranslator({
      locale: 'en',
      messages: { checklist: { finished: 'Read the <faq>FAQ</faq>.' } },
      namespace: 'checklist',
    })
    const markup = renderWithLinks(customRich(t, 'finished', {}, Environment.CUT, true))
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/faq')
    expect(container.querySelector('a')?.textContent).toBe('FAQ')
  })

  it.each([Environment.BC, Environment.CUT])('resolves namespaced ABC links for the %s public page', (env) => {
    const t = createTranslator({
      locale: 'fr',
      messages: { login: { explanation: 'Développé par <abcAssociation>ABC</abcAssociation>.' } },
      namespace: 'login',
    })
    const markup = renderWithLinks(customRich(t, 'explanation', {}, env, true), 'fr')
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/abc')
  })
})
