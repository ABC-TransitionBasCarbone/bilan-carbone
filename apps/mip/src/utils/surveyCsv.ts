import { createMipEngine, createMipEngineWithoutDefaults, RawRules } from '@/lib/publicodes/mip-engine'
import { getRulesMeta, sortQuestions } from '@/lib/publicodes/mip-rules'
import { getSurveyQuestionColumns, parseMipSimulationState } from '@/utils/survey'
import { getRuleCategoryKey, RULE_NAME_SEPARATOR } from '@abc-transitionbascarbone/common/publicodes/form/utils'
import { buildCsv, serializeCsvValue } from '@abc-transitionbascarbone/common/utils/csv'
import { isObject } from '@abc-transitionbascarbone/common/utils/object'
import Engine, { utils } from 'publicodes'

type CsvColumn = { ruleName: string; type: 'answer' | 'footprint' }
type CsvResponse = { answers: unknown; createdAt: Date }

const isActionQuestion = (name: string, actionNamespaces: string[]) =>
  actionNamespaces.some((action) => name === action || name.startsWith(`${action} . `))

const getSumReferences = (node: unknown): string[] => {
  if (!isObject(node)) {
    return []
  }

  const sum = Array.isArray(node.somme) ? node.somme.filter((item): item is string => typeof item === 'string') : []
  const variations = Array.isArray(node.variations) ? node.variations : []
  return [
    ...sum,
    ...getSumReferences(node.formule),
    ...getSumReferences(node.valeur),
    ...variations.flatMap((variation) =>
      isObject(variation) ? [...getSumReferences(variation.alors), ...getSumReferences(variation.sinon)] : [],
    ),
  ]
}

const getFootprintRules = (model: RawRules, engine: Engine): string[] => {
  const footprints = new Set<string>()
  const pending = Object.hasOwn(model, 'bilan') ? ['bilan'] : []
  const ruleNames = Object.keys(model)

  while (pending.length) {
    const ruleName = pending.pop()
    if (!ruleName || footprints.has(ruleName)) {
      continue
    }

    const rule = model[ruleName]
    if (
      isObject(rule) &&
      rule.question &&
      !('valeur' in rule || 'somme' in rule || 'formule' in rule || 'variations' in rule)
    ) {
      continue
    }

    footprints.add(ruleName)
    for (const reference of getSumReferences(rule)) {
      if (ruleNames.some((name) => name === reference || name.endsWith(`${RULE_NAME_SEPARATOR}${reference}`))) {
        const resolved = utils.disambiguateReference(engine.getParsedRules(), ruleName, reference)
        if (Object.hasOwn(model, resolved)) {
          pending.push(resolved)
        }
      }
    }
  }

  return [...footprints]
}

const groupColumns = (columns: CsvColumn[], parent: string): CsvColumn[] => {
  const prefix = `${parent}${RULE_NAME_SEPARATOR}`
  const grouped: CsvColumn[] = []
  const children = new Set<string>()

  for (const column of columns) {
    if (column.ruleName === parent) {
      grouped.push(column)
    } else if (column.ruleName.startsWith(prefix)) {
      const child = column.ruleName.slice(prefix.length).split(RULE_NAME_SEPARATOR, 1)[0]
      children.add(`${prefix}${child}`)
    }
  }

  return [...grouped, ...[...children].flatMap((child) => groupColumns(columns, child))]
}

const getSurveyCsvColumns = (model: RawRules): CsvColumn[] => {
  const engine = createMipEngine(model)
  const meta = getRulesMeta(engine)
  const actionRule = model.actions
  const actions =
    isObject(actionRule) && Array.isArray(actionRule.somme)
      ? actionRule.somme.filter((name): name is string => typeof name === 'string')
      : []
  // This legacy namespace contains action inputs shared by several actions.
  const actionNamespaces = [...actions, 'transport . voiture . boulot']
  const questionNames = new Set(
    getSurveyQuestionColumns(model)
      .map(({ ruleName }) => ruleName)
      .filter((name) => !isActionQuestion(name, actionNamespaces)),
  )
  const mosaicChildren = new Set(Object.values(meta.mosaicChildrenWithParent).flat())
  const questions = sortQuestions(
    engine,
    [...questionNames].filter((name) => !mosaicChildren.has(name)),
    meta,
    {},
  ).flatMap((name) => meta.mosaicChildrenWithParent[name] ?? [name])

  const footprints = getFootprintRules(model, engine)
  const categories = [
    ...new Set([
      ...meta.categories,
      ...questions.map(getRuleCategoryKey),
      ...footprints.filter((name) => name !== 'bilan').map(getRuleCategoryKey),
    ]),
  ]
  const columns: CsvColumn[] = footprints.includes('bilan') ? [{ ruleName: 'bilan', type: 'footprint' }] : []

  for (const category of categories) {
    const categoryQuestions = questions.filter(
      (name) => getRuleCategoryKey(name) === category && questionNames.has(name) && !footprints.includes(name),
    )
    const categoryFootprints = footprints.filter((name) => getRuleCategoryKey(name) === category)
    columns.push(
      ...groupColumns(
        [
          ...categoryQuestions.map((ruleName): CsvColumn => ({ ruleName, type: 'answer' })),
          ...categoryFootprints.map((ruleName): CsvColumn => ({ ruleName, type: 'footprint' })),
        ],
        category,
      ),
    )
  }

  return columns
}

export const buildSurveyResponsesCsv = (model: RawRules, responses: CsvResponse[]): string => {
  const columns = getSurveyCsvColumns(model)
  const engine = createMipEngineWithoutDefaults(model)
  const rows = responses.map((response, index) => {
    const { situation } = parseMipSimulationState(response.answers)
    engine.setSituation(situation)

    return [
      String(index + 1),
      response.createdAt.toISOString(),
      ...columns.map(({ ruleName, type }) => {
        if (type === 'answer') {
          return serializeCsvValue(situation[ruleName])
        }

        const value = engine.evaluate(ruleName).nodeValue
        if (value !== null && (typeof value !== 'number' || !Number.isFinite(value))) {
          throw new Error(`Invalid footprint value for "${ruleName}" in response ${index + 1}`)
        }
        return serializeCsvValue(Math.ceil(value ?? 0))
      }),
    ]
  })

  return buildCsv(['Index reponse', 'Date reponse', ...columns.map(({ ruleName }) => ruleName)], rows)
}
