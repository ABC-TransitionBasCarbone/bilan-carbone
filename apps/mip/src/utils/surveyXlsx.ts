import { XLSX_CATEGORY_COLORS } from '@/constants/style'
import { createMipEngine, createMipEngineWithoutDefaults, RawRules } from '@/lib/publicodes/mip-engine'
import { getRulesMeta, sortQuestions } from '@/lib/publicodes/mip-rules'
import { getSurveyQuestionColumns, parseMipSimulationState } from '@/utils/survey'
import { getRuleCategoryKey, RULE_NAME_SEPARATOR } from '@abc-transitionbascarbone/common/publicodes/form/utils'
import { isObject } from '@abc-transitionbascarbone/common/utils/object'
import { Buffer } from 'node:buffer'
import Engine, { utils } from 'publicodes'
import * as XLSX from 'xlsx'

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

export const getFootprintRules = (model: RawRules, engine: Engine): string[] => {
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

const getXmlCollection = (xml: string, name: string) => {
  const match = xml.match(new RegExp(`<${name} count="(\\d+)">([\\s\\S]*?)</${name}>`))
  if (!match) {
    throw new Error(`Missing ${name} in generated XLSX`)
  }
  return { count: Number(match[1]), xml: match[0], contents: match[2] }
}

const appendXmlCollectionItems = (xml: string, name: string, items: string[]): string => {
  if (items.length === 0) {
    return xml
  }

  const collection = getXmlCollection(xml, name)
  return xml.replace(
    collection.xml,
    `<${name} count="${collection.count + items.length}">${collection.contents}${items.join('')}</${name}>`,
  )
}

const getExcelColumnNumber = (columnName: string): number =>
  columnName.split('').reduce((column, letter) => column * 26 + letter.charCodeAt(0) - 64, 0)

const addColumnStyles = (workbookBuffer: Buffer, columns: XlsxColumn[]): Buffer => {
  const archive = XLSX.CFB.read(workbookBuffer, { type: 'buffer', fileType: 'zip' })
  const stylesFile = XLSX.CFB.find(archive, '/xl/styles.xml')
  const worksheetFile = XLSX.CFB.find(archive, '/xl/worksheets/sheet1.xml')
  if (!stylesFile || !worksheetFile) {
    throw new Error('Missing styles or worksheet XML in generated XLSX')
  }

  let stylesXml = String(stylesFile.content)
  const fonts = getXmlCollection(stylesXml, 'fonts')
  const fills = getXmlCollection(stylesXml, 'fills')
  const cellXfs = getXmlCollection(stylesXml, 'cellXfs')
  const whiteFont =
    '<font><b/><color rgb="FFFFFFFF"/><sz val="12"/><name val="Calibri"/><family val="2"/><scheme val="minor"/></font>'
  const newFonts = columns.some(({ type }) => type === 'answer') ? [whiteFont] : []
  const newFills: string[] = []
  const newCellXfs: string[] = []
  const fillIds = new Map<string, number>()
  const styleIds = new Map<string, number>()
  const styleByColumn = new Map<number, number>()

  for (const [index, column] of columns.entries()) {
    const category = column.ruleName === 'bilan' ? 'total' : getRuleCategoryKey(column.ruleName)
    const categoryColor = XLSX_CATEGORY_COLORS[category] ?? XLSX_CATEGORY_COLORS.total
    const isAnswer = column.type === 'answer'
    const fillColor = adjustColor(categoryColor, isAnswer ? 0.18 : 0.72, isAnswer ? 0 : 255)
    const styleKey = `${fillColor}:${isAnswer}`
    let styleId = styleIds.get(styleKey)

    if (styleId === undefined) {
      let fillId = fillIds.get(fillColor)
      if (fillId === undefined) {
        fillId = fills.count + newFills.length
        fillIds.set(fillColor, fillId)
        newFills.push(
          `<fill><patternFill patternType="solid"><fgColor rgb="FF${fillColor}"/><bgColor indexed="64"/></patternFill></fill>`,
        )
      }

      styleId = cellXfs.count + newCellXfs.length
      styleIds.set(styleKey, styleId)
      newCellXfs.push(
        `<xf numFmtId="0" fontId="${isAnswer ? fonts.count : 0}" fillId="${fillId}" borderId="0" xfId="0" applyFont="${Number(isAnswer)}" applyFill="1"/>`,
      )
    }

    styleByColumn.set(index + 3, styleId)
  }

  stylesXml = appendXmlCollectionItems(stylesXml, 'fonts', newFonts)
  stylesXml = appendXmlCollectionItems(stylesXml, 'fills', newFills)
  stylesXml = appendXmlCollectionItems(stylesXml, 'cellXfs', newCellXfs)
  stylesFile.content = Buffer.from(stylesXml, 'utf8')

  const worksheetXml = String(worksheetFile.content).replace(/<c\b[^>]*\/?>/g, (cellXml) => {
    const reference = cellXml.match(/\br="([A-Z]+)\d+"/)?.[1]
    if (!reference) {
      return cellXml
    }

    const styleId = styleByColumn.get(getExcelColumnNumber(reference))
    return styleId === undefined
      ? cellXml
      : cellXml.replace(/(\/?)>$/, (_, slash: string) => ` s="${styleId}"${slash}>`)
  })
  worksheetFile.content = Buffer.from(worksheetXml, 'utf8')

  return XLSX.CFB.write(archive, { type: 'buffer', fileType: 'zip' })
}

export const buildSurveyResponsesXlsx = (model: RawRules, responses: SurveyResponse[]): string => {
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
          return situation[ruleName] ?? ''
        }

        const value = engine.evaluate(ruleName).nodeValue
        if (value !== null && (typeof value !== 'number' || !Number.isFinite(value))) {
          throw new Error(`Invalid footprint value for "${ruleName}" in response ${index + 1}`)
        }
        return Math.ceil(value ?? 0)
      }),
    ]
  })

  const worksheet = XLSX.utils.aoa_to_sheet([
    ['Index reponse', 'Date reponse', ...columns.map(({ ruleName }) => ruleName)],
    ...rows,
  ])
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Reponses')

  const workbookBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' })
  return addColumnStyles(workbookBuffer, columns).toString('base64')
}
