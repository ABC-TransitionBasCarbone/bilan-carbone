import { DEFAULT_FUZZY_OPTIONS } from '@/constants/fuse.constant'
import { KG_CO2E_PREFIX } from '@/constants/import'
import { GroupedImportMessage, ImportError, ImportWarning } from '@/types/import.types'
import { Unit } from '@abc-transitionbascarbone/common/db/enums'
import { LocaleType } from '@abc-transitionbascarbone/common/i18n/config'
import { normalizeString } from '@abc-transitionbascarbone/common/utils/parsing'
import Fuse from 'fuse.js'
import { BcTranslations, extractAllForms, getBcTranslations, getSingularForm } from './translation.utils'

type ImportNameMatch<T> = { status: 'matched'; item: T } | { status: 'ambiguous' | 'notFound' }

export function groupImportMessages<T extends ImportError | ImportWarning>(
  importMessageList: T[],
): GroupedImportMessage<T>[] {
  const groupsByMessage = new Map<string, GroupedImportMessage<T>>()
  for (const importMessage of importMessageList) {
    const { lineNumber, ...messageWithoutLine } = importMessage
    const groupKey = JSON.stringify(messageWithoutLine, (_key, value: unknown) =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([firstKey], [secondKey]) => firstKey.localeCompare(secondKey)))
        : value,
    )
    let groupedMessage = groupsByMessage.get(groupKey)
    if (!groupedMessage) {
      groupedMessage = { item: importMessage, lineNumbers: [] }
      groupsByMessage.set(groupKey, groupedMessage)
    }
    if (lineNumber !== null) {
      groupedMessage.lineNumbers.push(lineNumber)
    }
  }
  return Array.from(groupsByMessage.values(), (groupedMessage) => ({
    ...groupedMessage,
    lineNumbers: Array.from(new Set(groupedMessage.lineNumbers)).sort((a, b) => a - b),
  }))
}

function normalizeImportName(name: string): string {
  return normalizeString(name)
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/g, ' ')
}

// Calcul de distance entre deux mots sous forme de matrice
export const importNameDistance = (firstName: string, secondName: string, maxDistance: number): number => {
  let twoRowsBack = new Map<number, number>()
  let previousRow = new Map<number, number>()
  for (let secondIndex = 0; secondIndex <= Math.min(secondName.length, maxDistance); secondIndex++) {
    previousRow.set(secondIndex, secondIndex)
  }
  for (let firstIndex = 1; firstIndex <= firstName.length; firstIndex++) {
    const currentRow = new Map<number, number>()
    if (firstIndex <= maxDistance) {
      currentRow.set(0, firstIndex)
    }
    for (
      let secondIndex = Math.max(1, firstIndex - maxDistance);
      secondIndex <= Math.min(secondName.length, firstIndex + maxDistance);
      secondIndex++
    ) {
      let distance = Math.min(
        (previousRow.get(secondIndex) ?? Infinity) + 1,
        (currentRow.get(secondIndex - 1) ?? Infinity) + 1,
        (previousRow.get(secondIndex - 1) ?? Infinity) +
          (firstName[firstIndex - 1] === secondName[secondIndex - 1] ? 0 : 1),
      )
      if (
        firstIndex > 1 &&
        secondIndex > 1 &&
        firstName[firstIndex - 1] === secondName[secondIndex - 2] &&
        firstName[firstIndex - 2] === secondName[secondIndex - 1]
      ) {
        distance = Math.min(distance, (twoRowsBack.get(secondIndex - 2) ?? Infinity) + 1)
      }
      currentRow.set(secondIndex, distance)
    }
    twoRowsBack = previousRow
    previousRow = currentRow
  }
  return previousRow.get(secondName.length) ?? Infinity
}

function matchesImportNameInclusion(firstName: string, secondName: string): boolean {
  const compactFirstName = firstName.replace(/\s/g, '')
  const compactSecondName = secondName.replace(/\s/g, '')
  return compactFirstName.includes(compactSecondName) || compactSecondName.includes(compactFirstName)
}

export function matchImportName<T extends { name: string }>(name: string, candidates: T[]): ImportNameMatch<T> {
  const exactMatches = candidates.filter(
    (candidate) => candidate.name.trim().toLowerCase() === name.trim().toLowerCase(),
  )
  const normalizedName = normalizeImportName(name)
  const exactOrNormalizedMatches = exactMatches.length
    ? exactMatches
    : candidates.filter((candidate) => normalizeImportName(candidate.name) === normalizedName)
  if (exactOrNormalizedMatches.length > 0) {
    return exactOrNormalizedMatches.length === 1
      ? { status: 'matched', item: exactOrNormalizedMatches[0] }
      : { status: 'ambiguous' }
  }

  const closeMatches: T[] = []
  const inclusionMatches: T[] = []
  for (const candidate of candidates) {
    const normalizedCandidate = normalizeImportName(candidate.name)
    const shortestNameLength = Math.min(normalizedName.length, normalizedCandidate.length)
    if (shortestNameLength < 4) {
      continue
    }
    if ((normalizedName.match(/\d+/g) ?? []).join(',') !== (normalizedCandidate.match(/\d+/g) ?? []).join(',')) {
      continue
    }
    const maxDistance = shortestNameLength < 8 ? 1 : Math.min(2, Math.floor(shortestNameLength * 0.2))
    const isClose =
      Math.abs(normalizedName.length - normalizedCandidate.length) <= maxDistance &&
      importNameDistance(normalizedName, normalizedCandidate, maxDistance) <= maxDistance
    if (isClose) {
      closeMatches.push(candidate)
    } else if (matchesImportNameInclusion(normalizedName, normalizedCandidate)) {
      inclusionMatches.push(candidate)
    }
  }
  const closeOrInclusionMatches = closeMatches.length > 0 ? closeMatches : inclusionMatches
  return closeOrInclusionMatches.length === 1
    ? { status: 'matched', item: closeOrInclusionMatches[0] }
    : { status: closeOrInclusionMatches.length > 1 ? 'ambiguous' : 'notFound' }
}

export function matchLabelFromMap<T>(label: string | undefined | null, labelMap: Record<string, T>): T | null {
  if (!label) {
    return null
  }
  const normalizedLabel = label.trim().toLowerCase()
  if (normalizedLabel in labelMap) {
    return labelMap[normalizedLabel]
  }
  const labels = Object.keys(labelMap)
  const fuse = new Fuse(labels, DEFAULT_FUZZY_OPTIONS)
  const matches = fuse.search(normalizedLabel)
  if (matches.length > 0 && matches[0].item) {
    return labelMap[matches[0].item]
  }
  return null
}

export function matchLabelFromTranslations<T>(
  label: string | undefined | null,
  locale: LocaleType,
  buildMap: (translations: BcTranslations) => Record<string, T>,
): T | null {
  if (!label) {
    return null
  }
  return matchLabelFromMap(label, buildMap(getBcTranslations(locale)))
}

export function buildUnitLabelMap(translations: BcTranslations, units: Unit[]): Record<string, Unit> {
  const unitsByLabel: Record<string, Unit> = {}
  for (const unit of units) {
    const unitLabel = (translations.units as Record<string, string>)[unit]
    if (!unitLabel) {
      continue
    }
    for (const form of extractAllForms(unitLabel)) {
      const label = form.toLowerCase()
      if (!(label in unitsByLabel)) {
        unitsByLabel[label] = unit
      }
    }
  }
  return unitsByLabel
}

export function matchUnitLabelFromTranslations(
  label: string | undefined | null,
  locale: LocaleType,
  unitList: Unit[],
): Unit | null {
  return matchLabelFromTranslations(label, locale, (translations) => buildUnitLabelMap(translations, unitList))
}

/**
 * Filters and casts the entries to the target type.
 */
export function buildLabelMap<T extends string>(
  entries: Record<string, unknown>,
  keyFilter: (key: string) => boolean,
  toValue: (key: string) => T,
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(entries)
      .filter(([key, value]) => keyFilter(key) && typeof value === 'string')
      .map(([key, value]) => [(value as string).toLowerCase(), toValue(key)]),
  )
}

export const formatEf = (name: string | undefined, value: number | undefined, unit: string | undefined) =>
  [name, value !== undefined && unit ? `${value} ${unit}` : (value ?? unit)].filter(Boolean).join(' - ')

export function formatPrefixedUnitLabel(label: string): string {
  return `${KG_CO2E_PREFIX}${label}`
}

export function formatPrefixedUnitDisplay(locale: LocaleType, unit: Unit | string, customLabel?: string): string {
  if (unit === Unit.CUSTOM) {
    return formatPrefixedUnitLabel(customLabel ?? '')
  }
  const unitTranslation = (getBcTranslations(locale).units as Record<string, string>)[unit as string]
  const label = unitTranslation ? getSingularForm(unitTranslation) : (unit as string)
  return formatPrefixedUnitLabel(label)
}

export function formatPrefixedUnitDisplayOptional(locale: LocaleType, unit: string | undefined): string {
  if (!unit) {
    return ''
  }
  return formatPrefixedUnitDisplay(locale, unit)
}
