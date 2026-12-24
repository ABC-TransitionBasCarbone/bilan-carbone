import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { createTranslator, NextIntlClientProvider } from 'next-intl'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { customRich, parseInlineRichLinks } from './customRich'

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
    createElement('div', null, customRich(t, 'description', { env: Environment.BC, locale, params })),
  )
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('customRich inline links', () => {
  it('uses the URL as the visible label when the link has no text', () => {
    const markup = renderRich('<link href="https://example.com/method"></link>', 'en')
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
    const markup = renderRich('<link href="{documentationUrl}"></link>', 'en', {
      documentationUrl: 'https://example.com/method',
    })
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/method')
    expect(container.querySelector('a')?.textContent).toBe('https://example.com/method')
  })

  it('renders internal routes without opening a new tab', () => {
    const markup = renderRich('<link href="{objectivesUrl}">My objectives</link>', 'en', {
      objectivesUrl: '/etudes/123/trajectoires',
    })
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('/etudes/123/trajectoires')
    expect(container.querySelector('a')?.getAttribute('target')).toBeNull()
  })

  it('keeps the translated label and nested rich formatting', () => {
    const markup = renderRich('Read <link href="https://example.com/method"><b>the method</b></link>.', 'en')
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/method')
    expect(container.querySelector('.bold')?.textContent).toBe('the method')
  })

  it('keeps unsafe link labels readable without rendering anchors', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const markup = renderRich('<link href="javascript:alert(1)">the method</link>', 'en')
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.textContent).toBe('the method')
    expect(container.querySelector('a')).toBeNull()
    expect(console.error).toHaveBeenCalledWith(
      'customRich: invalid translated link',
      expect.objectContaining({ key: 'description', reason: 'invalid URL for inlineLink0' }),
    )
  })

  it('keeps legacy links mapped to the FAQ URL', () => {
    const markup = renderRich('<link>FAQ</link>')
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/faq')
  })

  it('uses the FAQ URL as the label for an empty legacy link', () => {
    const markup = renderRich('<link></link>')
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/faq')
    expect(container.querySelector('a')?.textContent).toBe('https://example.com/faq')
  })

  it('renders mailto links without opening a new tab', () => {
    const markup = renderRich('<link href="{supportUrl}">Contact support</link>', 'en', {
      supportUrl: 'mailto:support@example.com',
    })
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('mailto:support@example.com')
    expect(container.querySelector('a')?.getAttribute('target')).toBeNull()
    expect(container.querySelector('a')?.textContent).toBe('Contact support')
  })

  it('uses the current locale when an inline link has no explicit locale', () => {
    const t = createTranslator({
      locale: 'en',
      messages: { description: '<link href="{teamUrl}">My team</link>' },
    })
    const markup = renderToStaticMarkup(
      createElement(
        NextIntlClientProvider,
        { locale: 'en', messages: {} },
        createElement('div', null, customRich(t, 'description', { params: { teamUrl: '/equipe' } })),
      ),
    )
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('/equipe')
  })

  it('accepts named environment, locale, and params options', () => {
    const t = createTranslator({
      locale: 'en',
      messages: { description: '<link href="{teamUrl}">My team</link>' },
    })
    const markup = renderToStaticMarkup(
      createElement(
        'div',
        null,
        customRich(t, 'description', { env: Environment.BC, locale: 'en', params: { teamUrl: '/equipe' } }),
      ),
    )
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
    const linkTranslations = createTranslator({
      locale: 'en',
      messages: { faqUrl: 'https://example.com/faq' },
    })
    const markup = renderToStaticMarkup(
      createElement('div', null, customRich(t, 'finished', { env: Environment.CUT, linkTranslations })),
    )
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
    const linkTranslations = createTranslator({
      locale: 'fr',
      messages: { abcSiteUrl: 'https://example.com/abc' },
    })
    const markup = renderToStaticMarkup(
      createElement('div', null, customRich(t, 'explanation', { env, linkTranslations })),
    )
    const container = document.createElement('div')
    container.innerHTML = markup

    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://example.com/abc')
  })
})

describe('parseInlineRichLinks', () => {
  it('reports malformed link markup and leaves the message unchanged', () => {
    const onError = jest.fn()
    const result = parseInlineRichLinks('<link href="https://example.com">unclosed', 'a', undefined, onError)

    expect(result.isValid).toBe(false)
    expect(result.message).toBe('<link href="https://example.com">unclosed')
    expect(onError).toHaveBeenCalledWith('link count does not match the message')
  })
})
