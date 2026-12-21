import { CATEGORY_COLORS } from '@/constants/style'
import { createMipEngine, createMipEngineWithoutDefaults, RawRules } from '@/lib/publicodes/mip-engine'
import { getRulesMeta, sortQuestions } from '@/lib/publicodes/mip-rules'
import { getSurveyQuestionColumns, parseMipSimulationState } from '@/utils/survey'
import { getRuleCategoryKey, RULE_NAME_SEPARATOR } from '@abc-transitionbascarbone/common/publicodes/form/utils'
import { serializeCsvValue } from '@abc-transitionbascarbone/common/utils/csv'
import { isObject } from '@abc-transitionbascarbone/common/utils/object'
import { buildXlsx } from '@abc-transitionbascarbone/common/utils/xlsx'
import Engine, { utils } from 'publicodes'

type XlsxColumn = { ruleName: string; type: 'answer' | 'footprint' }
type SurveyResponse = { answers: unknown; createdAt: Date }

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

const groupColumns = (columns: XlsxColumn[], parent: string): XlsxColumn[] => {
  const prefix = `${parent}${RULE_NAME_SEPARATOR}`
  const grouped: XlsxColumn[] = []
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

const getSurveyXlsxColumns = (model: RawRules): XlsxColumn[] => {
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
  return [
    ...(footprints.includes('bilan') ? [{ ruleName: 'bilan', type: 'footprint' as const }] : []),
    ...categories.flatMap((category) => {
      const categoryQuestions = questions.filter(
        (name) => getRuleCategoryKey(name) === category && questionNames.has(name) && !footprints.includes(name),
      )
      const categoryFootprints = footprints.filter((name) => getRuleCategoryKey(name) === category)
      return groupColumns(
        [
          ...categoryQuestions.map((ruleName): XlsxColumn => ({ ruleName, type: 'answer' })),
          ...categoryFootprints.map((ruleName): XlsxColumn => ({ ruleName, type: 'footprint' })),
        ],
        category,
      )
    }),
  ]
}

const adjustColor = (color: string, ratio: number, mixWith: number): string => {
  const channels = color.match(/.{2}/g)
  if (!channels || channels.length !== 3) {
    throw new Error(`Invalid XLSX category color "${color}"`)
  }

  return channels
    .map((channel) => Math.round(Number.parseInt(channel, 16) * (1 - ratio) + mixWith * ratio))
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()
}

const shouldUseBlackText = (color: string): boolean => {
  const channels = color.match(/.{2}/g)
  if (!channels || channels.length !== 3) {
    throw new Error(`Invalid XLSX fill color "${color}"`)
  }

  const luminance = channels
    .map((channel) => Number.parseInt(channel, 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0)
  return luminance > Math.sqrt(0.05 * 1.05) - 0.05
}

const validateCategoryColors = (colors: unknown): Record<string, string> => {
  if (!isObject(colors)) {
    throw new Error('Invalid XLSX category colors')
  }

  return Object.fromEntries(
    Object.keys(CATEGORY_COLORS).map((category) => {
      const color = colors[category]
      if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) {
        throw new Error(`Missing or invalid XLSX color for category "${category}"`)
      }

      return [category, color.slice(1).toUpperCase()]
    }),
  )
}

export const buildSurveyResponsesXlsx = async (
  model: RawRules,
  responses: SurveyResponse[],
  categoryColors: unknown = CATEGORY_COLORS,
): Promise<ArrayBuffer> => {
  const colors = validateCategoryColors(categoryColors)
  const columns = getSurveyXlsxColumns(model)
  const engine = createMipEngineWithoutDefaults(model)
  const rows = responses.map((response, index) => {
    const { situation } = parseMipSimulationState(response.answers)
    engine.setSituation(situation)

    return [
      index + 1,
      response.createdAt.toISOString(),
      ...columns.map(({ ruleName, type }) => {
        if (type === 'answer') {
          const value = situation[ruleName]
          if (value == null) {
            return ''
          }
          return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
            ? value
            : serializeCsvValue(value)
        }

        const evaluation = engine.evaluate(ruleName)
        const value = evaluation.nodeValue
        if (value === undefined) {
          console.warn('buildSurveyResponsesXlsx: unavailable footprint', {
            response: index + 1,
            ruleName,
            missingVariables: Object.keys(evaluation.missingVariables),
          })
          return ''
        }
        if (value !== null && (typeof value !== 'number' || !Number.isFinite(value))) {
          throw new Error(`Invalid footprint value for "${ruleName}" in response ${index + 1}`)
        }
        return Math.ceil(value ?? 0)
      }),
    ]
  })

  return buildXlsx([
    {
      name: 'Reponses',
      rows: [['Index reponse', 'Date reponse', ...columns.map(({ ruleName }) => ruleName)], ...rows],
      configureWorksheet: (worksheet) => {
        for (const [index, column] of columns.entries()) {
          const category = column.ruleName === 'bilan' ? 'total' : getRuleCategoryKey(column.ruleName)
          const key = Object.hasOwn(CATEGORY_COLORS, category) ? category : 'total'
          const categoryColor = colors[key]
          const fillColor =
            column.ruleName === 'bilan' || column.type === 'footprint'
              ? adjustColor(categoryColor, 0.72, 255)
              : categoryColor
          const excelColumn = worksheet.getColumn(index + 3)
          excelColumn.font = {
            name: 'Calibri',
            size: 12,
            family: 2,
            scheme: 'minor',
            bold: column.type === 'answer',
          }
          const header = worksheet.getRow(1).getCell(index + 3)
          header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${fillColor}` } }
          header.font = {
            ...excelColumn.font,
            color: { argb: shouldUseBlackText(fillColor) ? 'FF000000' : 'FFFFFFFF' },
          }
        }
      },
    },
  ])
}
