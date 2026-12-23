import { getSurveyCategoryKeysFromParsedRules, RawRules } from '@/lib/publicodes/mip-engine'
import {
  getRelativeRuleName,
  getRuleCategoryKey,
  getRuleParentName,
  getRuleSubCategoryKey,
  RULE_NAME_SEPARATOR,
} from '@abc-transitionbascarbone/common/publicodes/form/utils'
import { isSommeNode, safeEvaluate } from '@abc-transitionbascarbone/common/publicodes/utils'
import { isStringArray } from '@abc-transitionbascarbone/common/utils/array'
import { isObject } from '@abc-transitionbascarbone/common/utils/object'
import Engine, { reduceAST, Rule, Situation, utils, type ASTNode } from 'publicodes'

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
  liens?: string[]
  icones: string
}

export const getInformationLinks = (value: unknown, ruleKey: string): string[] | undefined => {
  if (value === undefined) {
    return undefined
  }
  if (isStringArray(value)) {
    return value
  }
  console.error('Invalid model links', { ruleKey })
  return undefined
}

export enum MipQuestionType {
  NoRenderableQuestion = 'noRenderableQuestion',
  Mosaic = 'mosaic',
  Choices = 'choices',
  Boolean = 'boolean',
  Number = 'number',
}

export type MissingVariables = Record<string, number>

const notificationSeverities = { error: true, warning: true, info: true, success: true } as const
type NotificationSeverity = keyof typeof notificationSeverities

const isNotificationSeverity = (value: unknown): value is NotificationSeverity =>
  typeof value === 'string' && Object.hasOwn(notificationSeverities, value)

export type MipRulesMeta = {
  root: string
  everyQuestions: string[]
  mosaicChildrenWithParent: Record<string, string[]>
  notifications: { ruleName: string; description: string; references: string[]; severity?: NotificationSeverity }[]
  categories: string[]
  subcategories: string[]
  rawMissingVariables: MissingVariables
}

const MAX = Number.MAX_SAFE_INTEGER

const booleanSecureTypes = ['présent', 'propriétaire']

const getChoiceOption = (rawNode?: Rule): unknown => {
  const formula = rawNode?.formule
  const source = isObject(formula) ? formula : rawNode
  return source && Object.hasOwn(source, 'une possibilité') ? source['une possibilité'] : undefined
}

export const getQuestionType = (engine: Engine, ruleName: string): MipQuestionType => {
  const rawNode = engine.getParsedRules()[ruleName]?.rawNode
  if (!rawNode?.question) {
    return MipQuestionType.NoRenderableQuestion
  }
  if (rawNode.mosaique) {
    return MipQuestionType.Mosaic
  }

  const evaluation = engine.evaluate(ruleName)
  const unePossibilite = getChoiceOption(rawNode)

  if (
    (rawNode.unité === undefined && typeof evaluation.nodeValue !== 'number') ||
    booleanSecureTypes.some((key) => ruleName.includes(key))
  ) {
    return unePossibilite ? MipQuestionType.Choices : MipQuestionType.Boolean
  }

  return MipQuestionType.Number
}

// Optimized models unfold `formule`, so `somme` can sit at the root, in `formule` or in `variations`.
export const getSomme = (rawNode?: Rule): string[] | undefined => {
  if (!rawNode) {
    return undefined
  }
  const source = isObject(rawNode.formule) ? rawNode.formule : rawNode
  if (isSommeNode(source)) {
    return source.somme
  }
  if (Array.isArray(source.variations)) {
    const sums = source.variations.flatMap((variation) => {
      if (!isObject(variation)) {
        return []
      }
      const branch = variation.alors ?? variation.sinon
      return isSommeNode(branch) ? branch.somme : []
    })
    return sums.length > 0 ? sums : undefined
  }
  return undefined
}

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

  return { key, titre, description, liens: getInformationLinks(rule.liens, key), icones: getRuleIcons(rule) }
}

/**
 * Sub-posts of a category are the rules composing its sum (directly or through `variations`).
 */
export const getSubPostKeys = (engine: Engine, categoryKey: string): string[] => {
  const parsedRules = engine.getParsedRules()
  return [
    ...new Set(
      disambiguate(
        engine,
        categoryKey,
        getActiveSum(engine, categoryKey, parsedRules[categoryKey]?.rawNode) ?? [],
      ).filter((key) => isObject(parsedRules[key]?.rawNode)),
    ),
  ]
}

export const getSubPostLabel = (model: RawRules, key: string): { titre: string; icones: string } => {
  const rule = (model as Record<string, unknown>)[key]
  const fallback = key.split(RULE_NAME_SEPARATOR).pop() ?? key
  if (!isObject(rule)) {
    return { titre: fallback, icones: '' }
  }
  return { titre: getRuleTitle(rule, fallback), icones: getRuleIcons(rule) }
}

const disambiguate = (engine: Engine, referencedIn: string, names: string[]): string[] =>
  names.map((name) => utils.disambiguateReference(engine.getParsedRules(), referencedIn, name))

type ActiveVariationNode = ASTNode<'variations'> & { isActive: true }

const isActiveVariationNode = (node: ASTNode): node is ActiveVariationNode =>
  node.nodeKind === 'variations' && 'isActive' in node && node.isActive === true

// Keep exhaustive sums for question discovery, but show only the evaluated branch in the completion summary.
const getActiveSum = (engine: Engine, categoryKey: string, rawNode?: Rule): string[] | undefined => {
  const source = isObject(rawNode?.formule) ? rawNode.formule : rawNode
  if (!isObject(source) || !Array.isArray(source.variations)) {
    return getSomme(rawNode)
  }

  const evaluatedCategory = engine.evaluate(categoryKey)
  if (!('explanation' in evaluatedCategory) || !('valeur' in evaluatedCategory.explanation)) {
    return undefined
  }

  let activeVariation: ActiveVariationNode | undefined
  reduceAST(
    (_, node) => {
      if (!activeVariation && isActiveVariationNode(node)) {
        activeVariation = node
      }
      return undefined
    },
    undefined,
    evaluatedCategory.explanation.valeur,
  )

  const activeBranch = activeVariation?.explanation.find(
    ({ condition }) => 'nodeValue' in condition && condition.nodeValue === true,
  )
  const activeBranchRule = activeBranch?.consequence.rawNode
  return isObject(activeBranchRule) ? getSomme(activeBranchRule) : undefined
}

export const getEveryQuestions = (engine: Engine): string[] =>
  Object.entries(engine.getParsedRules())
    .filter(([, rule]) => rule.rawNode?.question)
    .map(([ruleName]) => ruleName)

export const getMosaicChildrenWithParent = (engine: Engine): Record<string, string[]> =>
  Object.fromEntries(
    Object.entries(engine.getParsedRules()).flatMap(([ruleName, rule]) => {
      const mosaic = rule.rawNode?.mosaique
      return isObject(mosaic) && isStringArray(mosaic.options)
        ? [[ruleName, disambiguate(engine, ruleName, mosaic.options)]]
        : []
    }),
  )

export const getSubcategories = (engine: Engine, categories: string[]): string[] =>
  categories.flatMap((category) =>
    disambiguate(engine, category, getSomme(engine.getParsedRules()[category]?.rawNode) ?? []),
  )

const getNotificationRules = (engine: Engine): MipRulesMeta['notifications'] =>
  Object.entries(engine.getParsedRules()).flatMap(([ruleName, rule]) => {
    const { rawNode } = rule
    if (rawNode.type !== 'notification' || typeof rawNode.description !== 'string') {
      return []
    }

    const severity = rawNode.severity
    let validSeverity: NotificationSeverity | undefined
    if (isNotificationSeverity(severity)) {
      validSeverity = severity
    } else if (severity !== undefined) {
      console.error('Invalid notification severity', { ruleName, severity })
    }

    const references = reduceAST(
      (references, node) => {
        if (node.nodeKind === 'reference' && node.dottedName) {
          references.add(node.dottedName)
        }
        return undefined
      },
      new Set<string>(),
      rule.explanation.valeur,
    )
    return [
      {
        ruleName,
        description: rawNode.description,
        references: [...references],
        severity: validSeverity,
      },
    ]
  })

export const getQuestionNotifications = (
  engine: Engine,
  currentQuestion: string | null,
  meta: MipRulesMeta,
): MipRulesMeta['notifications'] => {
  if (!currentQuestion) {
    return []
  }

  const questions = [currentQuestion, ...(meta.mosaicChildrenWithParent[currentQuestion] ?? [])]
  return meta.notifications.filter((notification) => {
    const parent = getRuleParentName(notification.ruleName)
    const referencesQuestion = notification.references.some((reference) => meta.everyQuestions.includes(reference))
    const matchesQuestion =
      notification.references.some((reference) => questions.includes(reference)) ||
      (!referencesQuestion &&
        parent !== null &&
        (parent === currentQuestion ||
          getRelativeRuleName(parent, currentQuestion) !== null ||
          getRelativeRuleName(currentQuestion, parent) !== null))

    return (
      getRuleCategoryKey(notification.ruleName) === getRuleCategoryKey(currentQuestion) &&
      matchesQuestion &&
      engine.evaluate(notification.ruleName).nodeValue === true
    )
  })
}

const getRootMissingVariables = (engine: Engine, root: string): MissingVariables => {
  try {
    return engine.evaluate(root).missingVariables
  } catch {
    return {}
  }
}

const isApplicable = (engine: Engine, ruleName: string): boolean => {
  try {
    return engine.evaluate({ 'est applicable': ruleName }).nodeValue === true
  } catch {
    return false
  }
}

const getEngineWithFoldedDefaults = (engine: Engine, foldedSteps: string[]): Engine => {
  const situation = engine.getSituation()
  const rules = engine.getParsedRules()
  const defaults: Situation<string> = {}
  // A folded question is skipped, so use its default only to discover follow-ups, not as a user answer.
  for (const step of foldedSteps) {
    if (situation[step] !== undefined || !Object.hasOwn(rules[step]?.rawNode ?? {}, 'par défaut')) {
      continue
    }

    const value = engine.evaluate(step).nodeValue
    if (typeof value === 'string') {
      defaults[step] = `'${value}'`
    } else if (typeof value === 'boolean') {
      defaults[step] = value ? 'oui' : 'non'
    } else if (typeof value === 'number') {
      defaults[step] = value
    }
  }

  return Object.keys(defaults).length ? engine.shallowCopy().setSituation({ ...situation, ...defaults }) : engine
}

// Unconditional questions stay relevant once answered, even if their own answer disables them.
const getRawMissingVariables = (engine: Engine, root: string, everyQuestions: string[]): MissingVariables => {
  const rules = engine.getParsedRules()
  const pristineEngine = engine.shallowCopy().setSituation({})
  return Object.fromEntries(
    Object.entries(getRootMissingVariables(pristineEngine, root)).filter(
      ([ruleName]) =>
        everyQuestions.includes(ruleName) &&
        rules[ruleName]?.rawNode?.['applicable si'] === undefined &&
        rules[ruleName]?.rawNode?.['non applicable si'] === undefined,
    ),
  )
}

export const getRulesMeta = (engine: Engine, root = 'bilan'): MipRulesMeta => {
  const everyQuestions = getEveryQuestions(engine)
  const categories = getSurveyCategoryKeysFromParsedRules(engine.getParsedRules())
  return {
    root,
    everyQuestions,
    mosaicChildrenWithParent: getMosaicChildrenWithParent(engine),
    notifications: getNotificationRules(engine),
    categories,
    subcategories: getSubcategories(engine, categories),
    rawMissingVariables: getRawMissingVariables(engine, root, everyQuestions),
  }
}

export const getIsMissing = (ruleName: string, situation: Situation<string>, mosaicChildren: string[] = []): boolean =>
  [ruleName, ...mosaicChildren].every((name) => !situation[name] && situation[name] !== 0)

export const hasRuleAnswer = (
  ruleName: string,
  situation: Situation<string>,
  mosaicChildrenWithParent: Record<string, string[]> = {},
): boolean => {
  const relatedRules = [ruleName, ...(mosaicChildrenWithParent[ruleName] ?? [])]
  return relatedRules.some((name) => {
    const value = situation[name]
    return value !== undefined && value !== null
  })
}

const getRuleOrder = (rawNode?: Rule): number => {
  const order = rawNode?.ordre
  const value = typeof order === 'number' ? order : typeof order === 'string' ? Number.parseFloat(order) : NaN
  return Number.isFinite(value) ? value : MAX
}

const getIndex = (list: string[], value: string): number => {
  const index = list.indexOf(value)
  return index === -1 ? MAX : index
}

export const sortQuestions = (
  engine: Engine,
  questions: string[],
  meta: MipRulesMeta,
  missingVariables: MissingVariables,
): string[] => {
  const rules = engine.getParsedRules()
  return [...questions].sort((a, b) => {
    const categoryDiff =
      getIndex(meta.categories, getRuleCategoryKey(a)) - getIndex(meta.categories, getRuleCategoryKey(b))
    if (categoryDiff !== 0) {
      return categoryDiff
    }

    const orderDiff = getRuleOrder(rules[a]?.rawNode) - getRuleOrder(rules[b]?.rawNode)
    if (orderDiff !== 0) {
      return orderDiff
    }

    if (meta.mosaicChildrenWithParent[a] && b.startsWith(`${a} . `)) {
      return -1
    }
    if (meta.mosaicChildrenWithParent[b] && a.startsWith(`${b} . `)) {
      return 1
    }

    return (
      getIndex(meta.subcategories, getRuleSubCategoryKey(a)) - getIndex(meta.subcategories, getRuleSubCategoryKey(b)) ||
      (missingVariables[b] ?? 0) - (missingVariables[a] ?? 0)
    )
  })
}

export const getFormQuestions = (engine: Engine, meta: MipRulesMeta, foldedSteps: string[]) => {
  const situation = engine.getSituation()
  const questionEngine = getEngineWithFoldedDefaults(engine, foldedSteps)
  const mosaicChildren = Object.values(meta.mosaicChildrenWithParent).flat()
  const mosaicChildSet = new Set(mosaicChildren)
  const rules = questionEngine.getParsedRules()
  const missingVariables = Object.fromEntries(
    Object.entries(getRootMissingVariables(questionEngine, meta.root)).filter(([ruleName]) =>
      meta.everyQuestions.includes(ruleName),
    ),
  )

  // Keep single-option confirmations visible when evaluation omits them; mosaic children are grouped below.
  for (const question of meta.everyQuestions) {
    const choice = getChoiceOption(rules[question]?.rawNode)
    const possibilities =
      choice && typeof choice === 'object' && 'possibilités' in choice ? choice.possibilités : choice
    if (Array.isArray(possibilities) && possibilities.length === 1 && isApplicable(questionEngine, question)) {
      missingVariables[question] ??= 1
    }
  }

  for (const [parent, children] of Object.entries(meta.mosaicChildrenWithParent)) {
    const scores = children.map((child) => missingVariables[child]).filter((score) => score !== undefined)
    if (scores.length > 0) {
      missingVariables[parent] = Math.max(...scores)
      children.forEach((child) => delete missingVariables[child])
    }
  }

  const remainingQuestions = sortQuestions(
    engine,
    meta.everyQuestions.filter(
      (question) =>
        !mosaicChildSet.has(question) &&
        !foldedSteps.includes(question) &&
        question in missingVariables &&
        isApplicable(questionEngine, question),
    ),
    meta,
    missingVariables,
  )

  const relevantAnsweredQuestions = meta.everyQuestions.filter((question) => {
    const isMosaicChild = mosaicChildSet.has(question)
    const isAnswered =
      foldedSteps.includes(question) || hasRuleAnswer(question, situation, meta.mosaicChildrenWithParent)
    const wasMissingBeforeAnswers =
      question in meta.rawMissingVariables ||
      (meta.mosaicChildrenWithParent[question] ?? []).some((child) => child in meta.rawMissingVariables)

    return !isMosaicChild && isAnswered && (wasMissingBeforeAnswers || isApplicable(engine, question))
  })

  const relevantQuestions = sortQuestions(
    engine,
    [
      ...new Set([
        ...relevantAnsweredQuestions,
        ...remainingQuestions.filter((question) =>
          getIsMissing(question, situation, meta.mosaicChildrenWithParent[question]),
        ),
      ]),
    ],
    meta,
    missingVariables,
  )

  return { missingVariables, remainingQuestions, relevantAnsweredQuestions, relevantQuestions }
}

const isBranchQuestion = (question: string, branches: string[]): boolean =>
  branches.some((branch) => question.startsWith(`${branch} . `))

export const getStableQuestionOrder = (
  currentOrder: string[],
  currentQuestion: string | null,
  availableQuestions: string[],
  sortedQuestions: string[],
  mosaicChildrenWithParent: Record<string, string[]> = {},
): string[] => {
  const available = new Set(availableQuestions)
  const order = currentOrder.filter((question) => available.has(question))
  const additions = sortedQuestions.filter((question) => available.has(question) && !order.includes(question))

  const activeIndex = currentQuestion ? order.indexOf(currentQuestion) : -1
  order.splice(activeIndex >= 0 ? activeIndex + 1 : order.length, 0, ...additions)

  const sortedIndex = new Map(sortedQuestions.map((question, index) => [question, index]))
  const parents = Object.entries(mosaicChildrenWithParent).sort(
    ([parentA], [parentB]) => parentB.split(' . ').length - parentA.split(' . ').length,
  )

  for (const [parent, children] of parents) {
    const branches = children.map((child) => child.split(' . ').slice(0, -1).join(' . '))
    const groupedQuestions = new Set(
      sortedQuestions.filter((question) => available.has(question) && isBranchQuestion(question, branches)),
    )
    if (groupedQuestions.size === 0) {
      continue
    }

    const previousIndex = new Map(order.map((question, index) => [question, index]))
    const activeIndex = currentQuestion ? order.indexOf(currentQuestion) : -1
    const groups = new Map<string, string[]>()
    for (const branch of branches) {
      const branchQuestions = [...groupedQuestions].filter((question) => question.startsWith(`${branch} . `))
      if (branchQuestions.length > 0) {
        branchQuestions.sort((a, b) => {
          const previousA = previousIndex.get(a) ?? Number.MAX_SAFE_INTEGER
          const previousB = previousIndex.get(b) ?? Number.MAX_SAFE_INTEGER
          if (previousA <= activeIndex || previousB <= activeIndex) {
            return previousA - previousB
          }
          return (sortedIndex.get(a) ?? Number.MAX_SAFE_INTEGER) - (sortedIndex.get(b) ?? Number.MAX_SAFE_INTEGER)
        })
        groups.set(branch, branchQuestions)
      }
    }

    const orderedGroups = [...groups.entries()].sort(([, questionsA], [, questionsB]) => {
      const previousA = Math.min(
        ...questionsA.map((question) => previousIndex.get(question) ?? Number.MAX_SAFE_INTEGER),
      )
      const previousB = Math.min(
        ...questionsB.map((question) => previousIndex.get(question) ?? Number.MAX_SAFE_INTEGER),
      )
      return (
        previousA - previousB ||
        (sortedIndex.get(questionsA[0]) ?? Number.MAX_SAFE_INTEGER) -
          (sortedIndex.get(questionsB[0]) ?? Number.MAX_SAFE_INTEGER)
      )
    })
    const grouped = new Set(orderedGroups.flatMap(([, questions]) => questions))
    const ungroupedOrder = order.filter((question) => !grouped.has(question))
    const parentIndex = ungroupedOrder.indexOf(parent)
    if (parentIndex >= 0) {
      ungroupedOrder.splice(parentIndex + 1, 0, ...orderedGroups.flatMap(([, questions]) => questions))
      order.splice(0, order.length, ...ungroupedOrder)
    }
  }

  const categories = [...new Set(sortedQuestions.map(getRuleCategoryKey))]
  return order.sort((a, b) => getIndex(categories, getRuleCategoryKey(a)) - getIndex(categories, getRuleCategoryKey(b)))
}

export const getNextQuestion = (currentQuestion: string | null, orderedQuestions: string[]): string | null => {
  const currentIndex = currentQuestion ? orderedQuestions.indexOf(currentQuestion) : -1
  return orderedQuestions[currentIndex + 1] ?? null
}

// Unanswered mosaic siblings are set to a neutral value so the mosaic stops being missing.
export const getMosaicResetSituation = (
  engine: Engine,
  mosaicChildren: string[],
  situation: Situation<string>,
): Situation<string> =>
  Object.fromEntries(
    mosaicChildren
      .filter((child) => getIsMissing(child, situation))
      .map((child) => [child, getQuestionType(engine, child) === MipQuestionType.Boolean ? 'non' : 0]),
  )

// `plancher` clamps the evaluated value, so the raw situation input is compared instead.
export const getPlancherWarning = (engine: Engine, ruleName: string): string | null => {
  const rawNode = engine.getParsedRules()[ruleName]?.rawNode
  if (typeof rawNode?.plancher !== 'number' || typeof rawNode.avertissement !== 'string' || !rawNode.avertissement) {
    return null
  }
  const value = Number(engine.getSituation()[ruleName])
  return Number.isFinite(value) && value < rawNode.plancher ? rawNode.avertissement : null
}

export const getActions = (engine: Engine, actionsRule = 'actions'): string[] => {
  const somme = getSomme(engine.getParsedRules()[actionsRule]?.rawNode)
  if (!somme) {
    return []
  }
  return disambiguate(engine, actionsRule, somme)
    .map((action) => ({ action, value: safeEvaluate(engine, action) }))
    .sort((a, b) => b.value - a.value)
    .map(({ action }) => action)
}
