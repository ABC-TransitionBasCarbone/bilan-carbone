import { getSurveyCategoryKeysFromParsedRules } from '@/lib/publicodes/mip-engine'
import {
  getRelativeRuleName,
  getRuleCategoryKey,
  getRuleParentName,
  getRuleSubCategoryKey,
} from '@abc-transitionbascarbone/common/publicodes/form/utils'
import { safeEvaluate } from '@abc-transitionbascarbone/common/publicodes/utils'
import { isObject } from '@abc-transitionbascarbone/common/utils/object'
import Engine, { ASTNode, reduceAST, Rule, Situation, transformAST, utils } from 'publicodes'

export enum MipQuestionType {
  NoRenderableQuestion = 'noRenderableQuestion',
  Mosaic = 'mosaic',
  Choices = 'choices',
  Boolean = 'boolean',
  Number = 'number',
}

export type MissingVariables = Record<string, number>

export type MipRulesMeta = {
  root: string
  everyQuestions: string[]
  mosaicChildrenWithParent: Record<string, string[]>
  notifications: {
    ruleName: string
    description: string
    references: string[]
    undefinedQuestions: string[]
  }[]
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
  const rules = engine.getParsedRules()
  const rule = rules[ruleName]
  if (!rule?.rawNode) {
    return MipQuestionType.NoRenderableQuestion
  }
  const rawNode = rule.rawNode

  if (!rawNode.question) {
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
  if (isStringArray(source.somme)) {
    return source.somme
  }
  if (Array.isArray(source.variations)) {
    const first = source.variations[0]
    if (isObject(first) && isObject(first.alors) && isStringArray(first.alors.somme)) {
      return first.alors.somme
    }
  }
  return undefined
}

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string')

const disambiguate = (engine: Engine, referencedIn: string, names: string[]): string[] =>
  names.map((name) => utils.disambiguateReference(engine.getParsedRules(), referencedIn, name))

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

const getExplicitUndefinedQuestion = (node: ASTNode): string | undefined =>
  node.nodeKind === 'est non défini' &&
  node.explanation.nodeKind === 'reference' &&
  isObject(node.rawNode) &&
  node.rawNode['est non défini'] === node.explanation.name
    ? node.explanation.dottedName
    : undefined

const getNotificationRules = (engine: Engine, everyQuestions: string[]): MipRulesMeta['notifications'] =>
  Object.entries(engine.getParsedRules()).flatMap(([ruleName, rule]) => {
    const { rawNode } = rule
    if (rawNode.type !== 'notification' || typeof rawNode.description !== 'string') {
      return []
    }

    const dependencies = reduceAST(
      (acc, node) => {
        if (node.nodeKind === 'reference' && node.dottedName) {
          acc.references.add(node.dottedName)
        }
        const undefinedQuestion = getExplicitUndefinedQuestion(node)
        if (undefinedQuestion && everyQuestions.includes(undefinedQuestion)) {
          acc.undefinedQuestions.add(undefinedQuestion)
        }
        return undefined
      },
      { references: new Set<string>(), undefinedQuestions: new Set<string>() },
      rule.explanation.valeur,
    )
    return [
      {
        ruleName,
        description: rawNode.description,
        references: [...dependencies.references],
        undefinedQuestions: [...dependencies.undefinedQuestions],
      },
    ]
  })

export const getQuestionNotifications = (
  engine: Engine,
  currentQuestion: string | null,
  meta: MipRulesMeta,
  foldedSteps: string[],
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

    if (
      getRuleCategoryKey(notification.ruleName) !== getRuleCategoryKey(currentQuestion) ||
      !matchesQuestion ||
      engine.evaluate(notification.ruleName).nodeValue !== true
    ) {
      return false
    }

    const pendingQuestions = notification.undefinedQuestions.filter((question) => !foldedSteps.includes(question))
    if (!pendingQuestions.length) {
      return true
    }

    const hidePendingUndefined = transformAST((node) => {
      const question = getExplicitUndefinedQuestion(node)
      return question && pendingQuestions.includes(question)
        ? { nodeKind: 'constant', type: 'boolean', nodeValue: false }
        : undefined
    })
    return (
      engine.evaluate(hidePendingUndefined(engine.getRule(notification.ruleName).explanation.valeur)).nodeValue === true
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
    notifications: getNotificationRules(engine, everyQuestions),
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

  if (currentOrder.length === 0) {
    order.push(...additions)
  } else if (additions.length > 0) {
    const activeIndex = currentQuestion ? order.indexOf(currentQuestion) : -1
    order.splice(activeIndex >= 0 ? activeIndex + 1 : order.length, 0, ...additions)
  }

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
