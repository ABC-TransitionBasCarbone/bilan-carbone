import { formatInformationDescription } from '@/components/survey/completion/InformationDescription'
import type { InformationLinks } from '@/lib/publicodes/mip-rules'
import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const renderDescription = (description: string, links?: InformationLinks) => {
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

  it('supports named rich links', () => {
    const result = renderDescription('Voir <source><b>rapport</b></source> et <autre>guide</autre>.', {
      source: 'https://example.com/report',
      autre: 'https://example.com/guide',
    })
    const links = [...result.querySelectorAll('a')]

    expect(result.textContent).toBe('Voir rapport et guide.')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://example.com/report',
      'https://example.com/guide',
    ])
    expect(links.every((link) => link.target === '_blank' && link.rel === 'noreferrer noopener')).toBe(true)
    expect(links[0].querySelector('.bold')?.textContent).toBe('rapport')
  })

  it('preserves plain text and unsupported Markdown links', () => {
    const text = 'Voir [ici]() ou [lien](javascript:alert)'
    expect(renderDescription(text).textContent).toBe(text)
  })

  it('keeps invalid links readable without rendering unsafe URLs', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const result = renderDescription('Voir <source>le rapport</source>', { source: 'javascript:alert(1)' })

    expect(result.textContent).toBe('Voir le rapport')
    expect(result.querySelector('a')).toBeNull()
    expect(error).toHaveBeenCalledWith(
      'InformationDescription: invalid model content',
      expect.objectContaining({ ruleKey: 'test.rule' }),
    )
  })

  it.each([
    ['a reserved tag', '<b>texte</b>', { b: 'https://example.com' }],
    ['a reserved interpolation name', '<mipOpenBrace>texte</mipOpenBrace>', { mipOpenBrace: 'https://example.com' }],
    ['an invalid tag name', '<bad.name>texte</bad.name>', { 'bad.name': 'https://example.com' }],
    ['an unknown tag', '<inconnu>texte</inconnu>', undefined],
    ['malformed rich text', '<b>texte', undefined],
  ])('reports %s and preserves the original description', (_case, description, links) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    expect(renderDescription(description, links).textContent).toBe(description)
    expect(error).toHaveBeenCalled()
  })
})
