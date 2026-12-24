import type { Prisma } from '@abc-transitionbascarbone/common/db'
import { marked } from 'marked'

const LEGACY_LINK = /<link href="([^"]*)">([\s\S]*?)<\/link>/g

export const convertLegacyLinks = (message: string) => {
  const converted = message.replace(LEGACY_LINK, (_match, href: string, label: string) => {
    const escapedLabel = label.replace(/\\/g, '\\\\').replace(/\[/g, '\\[').replace(/\]/g, '\\]')
    const link = `[${escapedLabel}](<${href}>)`
    const tokens = marked.Lexer.lexInline(link, { gfm: false })
    if (tokens.length !== 1 || tokens[0].type !== 'link' || tokens[0].href !== href || tokens[0].text !== label) {
      throw new Error('Cannot safely convert a legacy link to Markdown')
    }
    return link
  })

  if (/<\/?link\b/.test(converted)) {
    throw new Error('Cannot safely convert malformed or nested legacy links')
  }
  return converted
}

export const convertModelDescriptions = (value: Prisma.JsonValue): Prisma.JsonValue => {
  if (Array.isArray(value)) {
    return value.map(convertModelDescriptions)
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => {
        if (child === undefined) {
          throw new Error('Cannot migrate an undefined JSON value')
        }
        return [
          key,
          key === 'description' && typeof child === 'string'
            ? convertLegacyLinks(child)
            : convertModelDescriptions(child),
        ]
      }),
    )
  }
  if (typeof value === 'string' && /<link\s+href\s*=/.test(value)) {
    throw new Error('Cannot migrate a legacy link outside a description')
  }
  return value
}
