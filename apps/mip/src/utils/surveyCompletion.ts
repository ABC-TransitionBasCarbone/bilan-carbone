import { RawRules } from '@/lib/publicodes/mip-engine'
import { RULE_NAME_SEPARATOR } from '@abc-transitionbascarbone/common/publicodes/form/utils'
import { isObject } from '@abc-transitionbascarbone/common/utils/object'

export const PEDAGOGY_RULES_PREFIX = ['ui', 'pédagogie', 'sous catégories'].join(RULE_NAME_SEPARATOR)

export type PedagogyRule = {
  key: string
  titre: string
  icones: string
  actionKeys: string[]
  informationKeys: string[]
}

export type InformationContent = {
  key: string
  titre: string
  description: string
  icones: string
}

export type DescriptionSegment = { type: 'text'; content: string } | { type: 'link'; content: string; href: string }

const toStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []

const getRuleTitle = (rule: Record<string, unknown>, fallback: string): string =>
  typeof rule.titre === 'string' && rule.titre ? rule.titre : fallback

const getRuleIcons = (rule: Record<string, unknown>): string =>
  typeof rule['icônes'] === 'string' ? rule['icônes'] : ''

/**
 * Pedagogy rules (`ui . pédagogie . sous catégories . *`) connect a footprint value to the actions
 * and company-customizable informations to highlight on the completion screen.
 */
export const getPedagogyRules = (model: RawRules): PedagogyRule[] => {
  const rules = model as Record<string, unknown>

  return Object.entries(rules)
    .filter(([key]) => key.startsWith(`${PEDAGOGY_RULES_PREFIX}${RULE_NAME_SEPARATOR}`))
    .flatMap(([key, rule]) => {
      if (!isObject(rule)) {
        return []
      }

      const actionKeys = toStringArray(rule.actions)
      const informationKeys = toStringArray(rule.informations)
      if (actionKeys.length === 0 && informationKeys.length === 0) {
        return []
      }

      const fallbackTitle = key.slice(PEDAGOGY_RULES_PREFIX.length + RULE_NAME_SEPARATOR.length)
      return [
        { key, titre: getRuleTitle(rule, fallbackTitle), icones: getRuleIcons(rule), actionKeys, informationKeys },
      ]
    })
}

export const getInformationContent = (model: RawRules, key: string): InformationContent | null => {
  const rule = (model as Record<string, unknown>)[key]
  if (!isObject(rule)) {
    return null
  }

  const titre = typeof rule.titre === 'string' ? rule.titre.trim() : ''
  const description = typeof rule.description === 'string' ? rule.description.trim() : ''
  if (!titre && !description) {
    return null
  }

  return { key, titre, description, icones: getRuleIcons(rule) }
}

const collectSumEntries = (rule: Record<string, unknown>): string[] => {
  if (Array.isArray(rule.somme)) {
    return toStringArray(rule.somme)
  }

  if (Array.isArray(rule.variations)) {
    return rule.variations.flatMap((variation) => {
      if (!isObject(variation)) {
        return []
      }
      const branch = variation.alors ?? variation.sinon
      return isObject(branch) && Array.isArray(branch.somme) ? toStringArray(branch.somme) : []
    })
  }

  return []
}

/**
 * Sub-posts of a category are the rules composing its sum (directly or through `variations`).
 */
export const getSubPostKeys = (model: RawRules, categoryKey: string): string[] => {
  const rules = model as Record<string, unknown>
  const categoryRule = rules[categoryKey]
  if (!isObject(categoryRule)) {
    return []
  }

  const subPostKeys = collectSumEntries(categoryRule)
    .map((name) => `${categoryKey}${RULE_NAME_SEPARATOR}${name}`)
    .filter((key) => isObject(rules[key]))

  return [...new Set(subPostKeys)]
}

export const getSubPostLabel = (model: RawRules, key: string): { titre: string; icones: string } => {
  const rule = (model as Record<string, unknown>)[key]
  const fallback = key.split(RULE_NAME_SEPARATOR).pop() ?? key
  if (!isObject(rule)) {
    return { titre: fallback, icones: '' }
  }
  return { titre: getRuleTitle(rule, fallback), icones: getRuleIcons(rule) }
}

const MARKDOWN_LINK_PATTERN = /\[([^\]]+)\]\(([^()\s]+)\)/g

/**
 * Information descriptions come from the publicodes model and may contain markdown links.
 */
export const parseMarkdownLinks = (text: string): DescriptionSegment[] => {
  const segments: DescriptionSegment[] = []
  let lastIndex = 0

  for (const match of text.matchAll(MARKDOWN_LINK_PATTERN)) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: text.slice(lastIndex, match.index) })
    }
    segments.push({ type: 'link', content: match[1], href: match[2] })
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', content: text.slice(lastIndex) })
  }

  return segments
}
