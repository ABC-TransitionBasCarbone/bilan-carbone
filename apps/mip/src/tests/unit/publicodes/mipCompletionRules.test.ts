import { createMipEngine, createMipEngineWithoutDefaults, RawRules } from '@/lib/publicodes/mip-engine'
import mipModel from '@/lib/publicodes/mip-model-seed'
import {
  getInformationContent,
  getInformationLinks,
  getPedagogyRules,
  getSubcategories,
  getSubPostKeys,
  getSubPostLabel,
} from '@/lib/publicodes/mip-rules'
import { evaluateRuleValue } from '@abc-transitionbascarbone/common/publicodes/utils'
import { getPositiveNodeValue } from '@abc-transitionbascarbone/common/utils/number'
import {
  calculateSimpleLinearTrajectory,
  getTrajectoryReductionRates,
} from '@abc-transitionbascarbone/common/utils/trajectory'
import { describe, expect, it, jest } from '@jest/globals'

const DT_VOITURE_PEDAGOGY_KEY = 'ui . pédagogie . sous catégories . DT . voiture'

describe('getInformationLinks', () => {
  it('rejects malformed links without changing their order', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    expect(getInformationLinks(['https://example.com', 42], 'test.rule')).toBeUndefined()
    expect(error).toHaveBeenCalledWith('Invalid model links', { ruleKey: 'test.rule' })
    error.mockRestore()
  })

  it('keeps the fuel question links in the parsed model', () => {
    const rules = createMipEngineWithoutDefaults(mipModel).getParsedRules()
    for (const key of [
      'DT . voiture . thermique . carburant',
      'transport . voiture . thermique . carburant',
    ] as const) {
      expect(rules[key].rawNode).toMatchObject({ liens: mipModel[key].liens })
    }
  })
})

describe('getPedagogyRules', () => {
  it('extracts pedagogy rules with their actions and informations from the seed model', () => {
    const pedagogyRules = getPedagogyRules(mipModel)

    expect(pedagogyRules.length).toBeGreaterThan(0)
    expect(pedagogyRules.every((rule) => rule.key.startsWith('ui . pédagogie . sous catégories . '))).toBe(true)

    const dtVoiture = pedagogyRules.find((rule) => rule.key === DT_VOITURE_PEDAGOGY_KEY)
    expect(dtVoiture).toBeDefined()
    expect(dtVoiture?.titre).toBe('déplacement domicile - travail en voiture')
    expect(dtVoiture?.actionKeys).toContain('DT . voiture . faire du covoiturage')
    expect(dtVoiture?.informationKeys).toEqual([
      'informations regionales . DT . voiture . covoiturage',
      'informations regionales . DT . voiture . écoconduite',
    ])
  })

  it('keeps pedagogy rules without actions or informations for the top three', () => {
    const model = {
      'ui . pédagogie . sous catégories . vide': { titre: 'Vide', valeur: 'poste' },
      'ui . pédagogie . sous catégories . rempli': { actions: ['poste . action'] },
    } as RawRules

    const pedagogyRules = getPedagogyRules(model)

    expect(pedagogyRules).toHaveLength(2)
    expect(pedagogyRules[0]).toMatchObject({
      key: 'ui . pédagogie . sous catégories . vide',
      titre: 'Vide',
      actionKeys: [],
      informationKeys: [],
    })
    expect(pedagogyRules[1]).toMatchObject({
      key: 'ui . pédagogie . sous catégories . rempli',
      titre: 'rempli',
      actionKeys: ['poste . action'],
      informationKeys: [],
    })
  })
})

describe('getInformationContent', () => {
  it('loads the indicative seed trajectory and applies its yearly rates', () => {
    const key = 'informations regionales . encart trajectoire personalisé'
    const information = getInformationContent(mipModel, key)
    const rates = getTrajectoryReductionRates(mipModel, key)

    expect(information?.description).toContain('ne constituent pas un engagement')
    if (!rates) {
      throw new Error('Missing seed trajectory rates')
    }

    const trajectory = calculateSimpleLinearTrajectory(1000, 2026, rates)
    expect(trajectory.find((point) => point.year === 2030)?.value).toBeCloseTo(600)
    expect(trajectory.find((point) => point.year === 2050)?.value).toBeCloseTo(120)
  })

  it('returns the customizable content of an information rule from the seed model', () => {
    const information = getInformationContent(mipModel, 'informations regionales . DT . voiture . covoiturage')

    expect(information).not.toBeNull()
    expect(information?.titre.length).toBeGreaterThan(0)
    expect(information?.description.length).toBeGreaterThan(0)
  })

  it('loads ordered links from seed information rules', () => {
    const information = getInformationContent(mipModel, 'informations regionales . transport . alternartives train')

    expect(information).toMatchObject({
      description: "C'est sur <link>SNCF Connect</link>",
      liens: ['https://www.sncf-connect.com/'],
    })
  })

  it('accepts a description without a title', () => {
    const model = {
      information: { description: 'Voir <link>le rapport</link>', liens: ['https://example.com'] },
    } as RawRules

    expect(getInformationContent(model, 'information')).toMatchObject({
      description: 'Voir <link>le rapport</link>',
      liens: ['https://example.com'],
    })
  })

  it('returns null for unknown or empty rules', () => {
    expect(getInformationContent(mipModel, 'informations regionales . inconnue')).toBeNull()
    expect(getInformationContent({ vide: {} } as RawRules, 'vide')).toBeNull()
  })
})

describe('getSubPostKeys', () => {
  it('extracts sub-posts from a category sum in the seed model', () => {
    const subPosts = getSubPostKeys(createMipEngine(mipModel), 'transport')

    expect(subPosts).toContain('transport . avion')
    expect(subPosts).toContain('transport . hébergement')
    expect(subPosts).toContain('transport . voiture')
    expect(subPosts).not.toContain('transport . train déplacements pro')
  })

  it('extracts sub-posts from a category defined through variations (DT)', () => {
    const subPosts = getSubPostKeys(createMipEngine(mipModel), 'DT')

    expect(subPosts).toContain('DT . voiture')
    expect(subPosts).toContain('DT . train')
    expect(subPosts).toContain('DT . transports commun')
  })

  it('returns no sub-posts for a category that does not exist', () => {
    const engine = createMipEngine({
      poste: { somme: ['existant'] },
      'poste . existant': { titre: 'Existant' },
    } as RawRules)

    expect(getSubPostKeys(engine, 'poste')).toEqual(['poste . existant'])
    expect(getSubPostKeys(engine, 'inconnu')).toEqual([])
  })

  it('resolves sums nested in formule, including references to sibling categories', () => {
    const engine = createMipEngine({
      DT: { formule: { somme: ['transport . avion', 'avion'] } },
      transport: { somme: ['avion'] },
      'transport . avion': { titre: 'Avion' },
      'DT . avion': { titre: 'Avion professionnel' },
    } as RawRules)

    expect(getSubPostKeys(engine, 'DT')).toEqual(['transport . avion', 'DT . avion'])
  })

  it('uses only the active variation branch for summary while keeping all branches for discovery', () => {
    const engine = createMipEngine({
      poste: {
        variations: [{ si: "mode = 'actif'", alors: { somme: ['actif'] } }, { sinon: { somme: ['inactif'] } }],
      },
      mode: { valeur: "'actif'" },
      actif: { valeur: 100 },
      inactif: { valeur: 200 },
    } as RawRules)

    expect(getSubPostKeys(engine.setSituation({ mode: "'actif'" }), 'poste')).toEqual(['actif'])
    expect(getSubPostKeys(engine.setSituation({ mode: "'inactif'" }), 'poste')).toEqual(['inactif'])
    expect(getSubcategories(engine, ['poste'])).toEqual(['actif', 'inactif'])
  })
})

describe('getSubPostLabel', () => {
  it('falls back to the rule name when the rule has no title', () => {
    expect(getSubPostLabel(mipModel, 'transport . avion')).toEqual({ titre: 'avion', icones: '✈️' })
    expect(getSubPostLabel(mipModel, 'transport . hébergement')).toEqual({ titre: 'Hébergement', icones: '🏨' })
  })
})

describe('completion screen pedagogy evaluation', () => {
  it('calculates the annual saving from limiting hot chocolate to one cup per workday', () => {
    const action = 'alimentation . boisson . réduire chocolat chaud . max un par jour'
    const pedagogyKey = 'ui . pédagogie . sous catégories . alimentation'
    const pedagogyRule = getPedagogyRules(mipModel).find(({ key }) => key === pedagogyKey)
    expect(pedagogyRule?.actionKeys).toContain(action)

    const engine = createMipEngineWithoutDefaults(mipModel, [action])
    const situation = {
      'DT . filtrage': 99,
      'DT . congé': 25,
      'alimentation . plats . végétalien . nombre': 0,
      'alimentation . plats . végétarien . nombre': 0,
      'alimentation . plats . viande blanche . nombre': 0,
      'alimentation . plats . viande rouge . nombre': 0,
      'alimentation . plats . poisson gras . nombre': 0,
      'alimentation . plats . poisson blanc . nombre': 0,
      'alimentation . boisson . chaude . café . nombre': 0,
      'alimentation . boisson . chaude . chocolat chaud . nombre': 2,
    }

    engine.setSituation(situation)
    expect(getPositiveNodeValue(evaluateRuleValue(engine, pedagogyKey))).toBeGreaterThan(0)
    const dailyFootprint = getPositiveNodeValue(
      evaluateRuleValue(engine, 'alimentation . boisson . chaude . chocolat chaud'),
    )
    expect(getPositiveNodeValue(evaluateRuleValue(engine, action))).toBeCloseTo((dailyFootprint / 2) * 226)

    engine.setSituation({ ...situation, 'alimentation . boisson . chaude . chocolat chaud . nombre': 1 })
    expect(getPositiveNodeValue(evaluateRuleValue(engine, action))).toBe(0)
  })

  it('calculates carpool savings with the action parameter default', () => {
    const action = 'DT . voiture . faire du covoiturage'
    const engine = createMipEngineWithoutDefaults(mipModel, [action]).setSituation({
      'DT . filtrage': 99,
      'DT . voiture . présent': 'oui',
      'DT . voiture . km': 50,
      'DT . voiture . utilisateur': "'propriétaire'",
      'DT . voiture . motorisation': "'thermique'",
      'DT . voiture . thermique . carburant': "'essence E5 ou E10'",
      'DT . voiture . voyageurs': 1,
    })

    expect(evaluateRuleValue(engine, `${action} . nombre de covoitureurs`)).toBe(1)
    expect(getPositiveNodeValue(evaluateRuleValue(engine, DT_VOITURE_PEDAGOGY_KEY))).toBeGreaterThan(0)
    const annualFootprintKg = getPositiveNodeValue(evaluateRuleValue(engine, 'DT . voiture . empreinte calculée'))
    const savingsKg = getPositiveNodeValue(evaluateRuleValue(engine, action))

    expect(annualFootprintKg).toBeGreaterThan(0)
    expect(savingsKg).toBeCloseTo(annualFootprintKg / 2)
  })

  it('evaluates a valid pedagogy rule and its action savings', () => {
    const engine = createMipEngineWithoutDefaults(mipModel).setSituation({
      'alimentation . plats . végétalien . nombre': 0,
      'alimentation . plats . végétarien . nombre': 0,
      'alimentation . plats . viande blanche . nombre': 3,
      'alimentation . plats . viande rouge . nombre': 2,
    })

    const alimentationValue = evaluateRuleValue(engine, 'ui . pédagogie . sous catégories . alimentation')
    expect(typeof alimentationValue).toBe('number')
    expect(alimentationValue as number).toBeGreaterThan(0)

    const actionSavings = evaluateRuleValue(engine, 'alimentation . devenir végétarien')
    expect(typeof actionSavings).toBe('number')
    expect(actionSavings as number).toBeGreaterThan(0)

    // Broken pedagogy rules (unresolvable formula) must evaluate to 0 so they are filtered out.
    expect(
      getPositiveNodeValue(evaluateRuleValue(engine, 'ui . pédagogie . sous catégories . divers . numérique')),
    ).toBe(0)
  })
})
