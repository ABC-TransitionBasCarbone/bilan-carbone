import { SURVEY_CATEGORY_KEYS } from '@/constants/survey'
import { RULE_NAME_SEPARATOR } from '@abc-transitionbascarbone/common/publicodes/form/utils'
import { isObject } from '@abc-transitionbascarbone/common/utils/object'
import { normalizeString } from '@abc-transitionbascarbone/common/utils/parsing'
import Engine, { parsePublicodes } from 'publicodes'

export type RawRules = Parameters<typeof parsePublicodes>[0]

const getMissingParentRuleNames = (rules: Record<string, unknown>): string[] => {
  const existing = new Set(Object.keys(rules))
  const missing = new Set<string>()

  for (const ruleName of existing) {
    const parts = ruleName.split(RULE_NAME_SEPARATOR)
    if (parts.length < 2) {
      continue
    }

    for (let depth = 1; depth < parts.length; depth++) {
      const parentName = parts.slice(0, depth).join(RULE_NAME_SEPARATOR)
      if (!existing.has(parentName)) {
        missing.add(parentName)
      }
    }
  }

  return [...missing]
}

const normalizeRulesWithMissingParents = (rules: RawRules): RawRules => {
  if (!isObject(rules)) {
    return rules
  }

  const normalizedRules: Record<string, unknown> = { ...rules }
  const missingParents = getMissingParentRuleNames(normalizedRules)

  for (const parentName of missingParents) {
    // Publicodes requires every dotted rule to have its parent namespace declared.
    normalizedRules[parentName] = {}
  }

  return normalizedRules as RawRules
}

export function createMipEngine(rules: RawRules): Engine {
  return new Engine(normalizeRulesWithMissingParents(rules), {
    flag: { filterNotApplicablePossibilities: true },
    strict: { situation: false },
  })
}

export const createMipEngineWithoutDefaults = (rules: RawRules, actionKeys: string[] = []): Engine => {
  const engine = createMipEngine(rules)
  const resultRules = { ...rules }

  for (const [ruleName, rule] of Object.entries(rules)) {
    if (
      !isObject(rule) ||
      !rule.question ||
      !('par défaut' in rule) ||
      actionKeys.some((key) => ruleName === key || ruleName.startsWith(`${key}${RULE_NAME_SEPARATOR}`))
    ) {
      continue
    }

    const type = engine.context.nodesTypes.get(engine.getRule(ruleName))?.type
    if (type === 'number' || type === 'boolean') {
      resultRules[ruleName] = { ...rule, 'par défaut': type === 'boolean' ? 'non' : 0 }
    }
  }

  return createMipEngine(resultRules)
}

const getSurveyCategoryKeysFromRules = (rules: Record<string, unknown>): string[] => {
  const bilanRule = rules.bilan
  const bilanSum =
    isObject(bilanRule) && Array.isArray(bilanRule.somme)
      ? bilanRule.somme
      : isObject(bilanRule) && isObject(bilanRule.rawNode) && Array.isArray(bilanRule.rawNode.somme)
        ? bilanRule.rawNode.somme
        : undefined

  if (bilanSum) {
    const categoryKeys = new Set<string>()

    for (const value of bilanSum) {
      if (typeof value !== 'string') {
        continue
      }

      const ruleName = value.trim()
      if (!ruleName || ruleName.includes(RULE_NAME_SEPARATOR)) {
        continue
      }

      categoryKeys.add(ruleName)
    }

    if (categoryKeys.size > 0) {
      return [...categoryKeys]
    }
  }

  const ruleKeysByNormalized = new Map<string, string>()
  for (const ruleKey of Object.keys(rules)) {
    const normalizedKey = normalizeString(ruleKey)
    if (!ruleKeysByNormalized.has(normalizedKey)) {
      ruleKeysByNormalized.set(normalizedKey, ruleKey)
    }
  }

  return SURVEY_CATEGORY_KEYS.map((key) => ruleKeysByNormalized.get(normalizeString(key)) ?? null).filter(
    (key): key is string => key !== null,
  )
}

export const getSurveyCategoryKeysFromRawRules = (rules: RawRules): string[] => {
  return getSurveyCategoryKeysFromRules(rules as Record<string, unknown>)
}

export const getSurveyCategoryKeysFromParsedRules = (parsedRules: ReturnType<Engine['getParsedRules']>): string[] => {
  return getSurveyCategoryKeysFromRules(parsedRules as Record<string, unknown>)
}
