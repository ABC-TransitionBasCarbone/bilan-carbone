import {
  createMipEngine,
  createMipEngineWithoutDefaults,
  getSurveyCategoryKeysFromRawRules,
} from '@/lib/publicodes/mip-engine'
import mipModel, { mipSeedResponses } from '@/lib/publicodes/mip-model-seed'
import { getFormQuestions, getRulesMeta } from '@/lib/publicodes/mip-rules'
import { getEntityFilterDefsFromModel } from '@/utils/entityFilter'
import {
  buildEntityFilterResults,
  computeAggregatesForSituations,
  createEmptyCategories,
  getSurveyQuestionColumns,
  parseMipSimulationState,
  resolveKeyStatsRules,
} from '@/utils/survey'
import { describe, expect, it } from '@jest/globals'

describe('MIP seed responses', () => {
  it('provides valid answers for every applicable question', () => {
    const columns = new Set(getSurveyQuestionColumns(mipModel).map(({ ruleName }) => ruleName))
    const engine = createMipEngineWithoutDefaults(mipModel)
    const formEngine = createMipEngine(mipModel)
    const formMeta = getRulesMeta(formEngine)

    expect(mipSeedResponses).toHaveLength(15)
    expect(new Set(mipSeedResponses.map(({ situation }) => JSON.stringify(situation))).size).toBe(15)
    expect(new Set(mipSeedResponses.map(({ situation }) => situation['DT . train . présent'])).size).toBeGreaterThan(1)
    expect(
      new Set(mipSeedResponses.map(({ situation }) => situation['alimentation . boisson . chaude . café . nombre']))
        .size,
    ).toBeGreaterThan(1)

    for (const response of mipSeedResponses) {
      const { situation } = parseMipSimulationState(JSON.stringify(response))
      expect(Object.keys(situation).length).toBeGreaterThan(0)
      expect(Object.keys(situation).every((key) => columns.has(key))).toBe(true)
      engine.setSituation(situation)
      expect(typeof engine.evaluate('bilan').nodeValue).toBe('number')
      formEngine.setSituation(situation)
      expect(getFormQuestions(formEngine, formMeta, response.foldedSteps).remainingQuestions).toEqual([])
    }
  })

  it('provides representative dashboard results across all entities', () => {
    const engine = createMipEngineWithoutDefaults(mipModel)
    const situations = mipSeedResponses.map(({ situation }) => situation)
    const categories = getSurveyCategoryKeysFromRawRules(mipModel)
    const results = buildEntityFilterResults(
      situations,
      getEntityFilterDefsFromModel(mipModel),
      engine,
      categories,
      createEmptyCategories(categories),
      resolveKeyStatsRules(mipModel),
    )
    const allResults = results[0]
    const getStat = (groupKey: string, statKey: string) =>
      allResults.keyStats.find(({ key }) => key === groupKey)?.stats.find(({ key }) => key === statKey)?.value

    expect(allResults.totalRespondents).toBe(15)
    expect(results.slice(1).every(({ totalRespondents }) => totalRespondents > 0)).toBe(true)
    expect(getStat('DT', 'carModeShare')).toBeGreaterThan(0)
    expect(getStat('DT', 'publicTransportModeShare')).toBeGreaterThan(0)
    expect(getStat('DT', 'activeModeShare')).toBeGreaterThan(0)
    expect(getStat('DT', 'avgCarKm')).toBeGreaterThan(0)
    expect(getStat('DT', 'avgPublicTransportKm')).toBeGreaterThan(0)
    expect(getStat('transport', 'trainModeShare')).toBe(47)
    expect(getStat('transport', 'carTravelModeShare')).toBeGreaterThan(0)
    expect(getStat('transport', 'planeTravelModeShare')).toBeGreaterThan(0)
    expect(getStat('transport', 'avgTravelKmByMode')).toBeGreaterThan(0)
    expect(getStat('transport', 'avgTravelNights')).toBeGreaterThan(0)
    expect(getStat('alimentation', 'vegMealsShare')).toBe(56)
    expect(getStat('alimentation', 'fullyVegetarianEmployees')).toBeGreaterThan(0)
    expect(getStat('alimentation', 'fullyVeganEmployees')).toBeGreaterThan(0)
    expect(getStat('alimentation', 'redMeatDailyEmployees')).toBeGreaterThan(0)
    expect(getStat('divers', 'aiRequestsPerDay')).toBe(24)
    expect(getStat('divers', 'videoHoursPerDay')).toBe(2.9)
    expect(getStat('divers', 'internetHoursPerDay')).toBe(3.7)
  })

  it('counts commute trains and estimates public transport distance from hours and speed', () => {
    const baseSituation = mipSeedResponses[0].situation
    const situations = [
      {
        ...baseSituation,
        'DT . train . présent': 'oui',
        'DT . train . heure': 1,
        'DT . transports commun . présent': 'non',
        'DT . transports commun . type . bus . présent': 'non',
        'DT . transports commun . type . bus . heures': 0,
        'DT . transports commun . type . métro ou tram . présent': 'non',
        'DT . transports commun . type . métro ou tram . heures': 0,
      },
      {
        ...baseSituation,
        'DT . train . présent': 'non',
        'DT . train . heure': 0,
        'DT . transports commun . présent': 'oui',
        'DT . transports commun . type . bus . présent': 'oui',
        'DT . transports commun . type . bus . heures': 1,
        'DT . transports commun . type . métro ou tram . présent': 'non',
        'DT . transports commun . type . métro ou tram . heures': 0,
      },
      {
        ...baseSituation,
        'DT . train . présent': 'non',
        'DT . train . heure': 0,
        'DT . transports commun . présent': 'oui',
        'DT . transports commun . type . bus . présent': 'non',
        'DT . transports commun . type . bus . heures': 0,
        'DT . transports commun . type . métro ou tram . présent': 'oui',
        'DT . transports commun . type . métro ou tram . heures': 1,
      },
      {
        ...baseSituation,
        'DT . train . présent': 'non',
        'DT . train . heure': 0,
        'DT . transports commun . présent': 'non',
        'DT . transports commun . type . bus . présent': 'non',
        'DT . transports commun . type . bus . heures': 0,
        'DT . transports commun . type . métro ou tram . présent': 'non',
        'DT . transports commun . type . métro ou tram . heures': 0,
      },
    ]
    const categories = getSurveyCategoryKeysFromRawRules(mipModel)
    const results = computeAggregatesForSituations(
      createMipEngineWithoutDefaults(mipModel),
      situations,
      categories,
      createEmptyCategories(categories),
      resolveKeyStatsRules(mipModel),
    )
    const getStat = (groupKey: string, statKey: string) =>
      results.keyStats.find(({ key }) => key === groupKey)?.stats.find(({ key }) => key === statKey)?.value

    expect(getStat('DT', 'publicTransportModeShare')).toBe(75)
    expect(getStat('DT', 'avgPublicTransportKm')).toBe(44)
  })

  it('counts red-meat meals daily from five meals in both the dashboard and Publicodes indicators', () => {
    const engine = createMipEngineWithoutDefaults(mipModel)
    const situations = [4, 5].map((meals) => ({
      ...mipSeedResponses[0].situation,
      'alimentation . plats . viande rouge . nombre': meals,
    }))
    const categories = getSurveyCategoryKeysFromRawRules(mipModel)
    const aggregates = computeAggregatesForSituations(
      engine,
      situations,
      categories,
      createEmptyCategories(categories),
      resolveKeyStatsRules(mipModel),
    )
    const redMeatDailyShare = aggregates.keyStats
      .find(({ key }) => key === 'alimentation')
      ?.stats.find(({ key }) => key === 'redMeatDailyEmployees')?.value
    const indicatorRule = 'ui . organisations . alimentation . fréquence viande rouge'

    expect(redMeatDailyShare).toBe(50)

    for (const [index, situation] of situations.entries()) {
      engine.setSituation(situation)
      expect(engine.evaluate(indicatorRule).nodeValue).toBe(index === 1)
    }
  })

  it('uses category CSS variables for dashboard categories, including empty results and unknown categories', () => {
    const keys = ['transport', 'alimentation', 'numérique', 'bureaux']
    const expected = [
      'var(--mip-category-transport)',
      'var(--mip-category-alimentation)',
      'var(--mip-category-numerique)',
      'var(--mip-category-bureaux)',
    ]
    const empty = createEmptyCategories(keys)
    const aggregates = computeAggregatesForSituations(
      createMipEngineWithoutDefaults(mipModel),
      [mipSeedResponses[0].situation],
      keys,
      empty,
      resolveKeyStatsRules(mipModel),
    )

    expect(empty.map(({ color }) => color)).toEqual(expected)
    expect(aggregates.categories.map(({ color }) => color)).toEqual(expected)
    expect(createEmptyCategories(['other'])[0].color).toBe('var(--primary-600)')
  })
})
