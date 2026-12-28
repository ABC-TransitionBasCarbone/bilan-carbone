import { normalizeString } from '@abc-transitionbascarbone/common/utils/parsing'

export type ImpactCo2DisplayMode = 'interstitial' | 'section'

const IMPACT_CO2_BASE_SEARCH = '?language=fr&theme=default'

const DT_TRANSPORT_MODES = [
  'intercites',
  'voiturethermique+1',
  'voiturethermique',
  'voitureelectrique+1',
  'voitureelectrique',
  'autocar',
  'marche',
  'velo',
  'veloelectrique',
  'busthermique',
  'tramway',
  'metro',
  'scooter',
  'moto',
  'rer',
  'buselectrique',
  'trottinette',
  'busgnv',
] as const

const PRO_TRANSPORT_MODES = [
  'tgv',
  'voiturethermique+1',
  'voiturethermique',
  'voitureelectrique+1',
  'voitureelectrique',
  'autocar',
  'moto',
  'ter',
  'avion',
  'intercites',
] as const

const encodeModeList = (modes: readonly string[]) => modes.map((mode) => encodeURIComponent(mode)).join(',')

const buildTransportWidgetSearch = (
  modes: readonly string[],
  defaultMode: 'list' | 'comparison',
  comparison?: readonly string[],
  km?: number,
): string => {
  const encodedModes = encodeModeList(modes)
  const comparisonSearch = comparison ? `&comparison=${encodeModeList(comparison)}` : ''
  const kmSearch = km ? `&km=${km}` : ''
  return `${IMPACT_CO2_BASE_SEARCH}&defaultMode=${defaultMode}${comparisonSearch}&modes=${encodedModes}${kmSearch}`
}

const IMPACT_CO2_WIDGET_BY_CATEGORY: Record<ImpactCo2DisplayMode, Partial<Record<string, string>>> = {
  interstitial: {
    DT: 'transport',
    transport: 'transport',
    alimentation: 'alimentation',
    divers: 'numerique',
    numerique: 'numerique',
    logement: 'quiz',
    bureaux: 'quiz',
  },
  section: {
    DT: 'transport',
    transport: 'transport',
    alimentation: 'alimentation',
    logement: 'chauffage',
    bureaux: 'chauffage',
  },
}

const TRANSPORT_WIDGET_SEARCH_BY_CATEGORY: Partial<Record<string, string>> = {
  DT: buildTransportWidgetSearch(DT_TRANSPORT_MODES, 'list', ['voiturethermique', 'autocar'], 10),
  transport: buildTransportWidgetSearch(PRO_TRANSPORT_MODES, 'list', undefined, 100),
}

const CATEGORY_KEY_ALIASES: Record<string, string> = {
  numerique: 'numerique',
  deplacements: 'transport',
}

const resolveCategoryKey = (categoryKey: string): string => {
  const normalized = normalizeString(categoryKey)
  return CATEGORY_KEY_ALIASES[normalized] ?? normalized
}

const resolveCategoryValue = (values: Partial<Record<string, string>>, categoryKey: string): string | undefined => {
  return values[categoryKey] ?? values[resolveCategoryKey(categoryKey)]
}

const DEFAULT_WIDGET_BY_MODE: Partial<Record<ImpactCo2DisplayMode, string>> = {
  interstitial: 'transport',
}

export const getImpactCo2WidgetType = (categoryKey: string, mode: ImpactCo2DisplayMode): string | undefined => {
  return resolveCategoryValue(IMPACT_CO2_WIDGET_BY_CATEGORY[mode], categoryKey) ?? DEFAULT_WIDGET_BY_MODE[mode]
}

export const getImpactCo2WidgetSearch = (categoryKey: string): string | undefined => {
  return resolveCategoryValue(TRANSPORT_WIDGET_SEARCH_BY_CATEGORY, categoryKey)
}
