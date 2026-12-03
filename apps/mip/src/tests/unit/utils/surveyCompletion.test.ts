import { createMipEngineWithoutDefaults, RawRules } from '@/lib/publicodes/mip-engine'
import mipModel from '@/lib/publicodes/mip-model-seed'
import {
  getInformationContent,
  getPedagogyRules,
  getSubPostKeys,
  getSubPostLabel,
  parseMarkdownLinks,
} from '@/utils/surveyCompletion'
import { evaluateRuleValue } from '@abc-transitionbascarbone/common/publicodes/utils'
import { getPositiveNodeValue } from '@abc-transitionbascarbone/common/utils/number'
import { describe, expect, it } from '@jest/globals'

const DT_VOITURE_PEDAGOGY_KEY = 'ui . pédagogie . sous catégories . DT . voiture'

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

  it('ignores pedagogy rules without actions nor informations', () => {
    const model = {
      'ui . pédagogie . sous catégories . vide': { titre: 'Vide', valeur: 'poste' },
      'ui . pédagogie . sous catégories . rempli': { actions: ['poste . action'] },
    } as RawRules

    const pedagogyRules = getPedagogyRules(model)

    expect(pedagogyRules).toHaveLength(1)
    expect(pedagogyRules[0]).toMatchObject({
      key: 'ui . pédagogie . sous catégories . rempli',
      titre: 'rempli',
      actionKeys: ['poste . action'],
      informationKeys: [],
    })
  })
})

describe('getInformationContent', () => {
  it('returns the customizable content of an information rule from the seed model', () => {
    const information = getInformationContent(mipModel, 'informations regionales . DT . voiture . covoiturage')

    expect(information).not.toBeNull()
    expect(information?.titre.length).toBeGreaterThan(0)
    expect(information?.description.length).toBeGreaterThan(0)
  })

  it('returns null for unknown or empty rules', () => {
    expect(getInformationContent(mipModel, 'informations regionales . inconnue')).toBeNull()
    expect(getInformationContent({ vide: {} } as RawRules, 'vide')).toBeNull()
  })
})

describe('getSubPostKeys', () => {
  it('extracts sub-posts from a category sum in the seed model', () => {
    const subPosts = getSubPostKeys(mipModel, 'transport')

    expect(subPosts).toContain('transport . avion')
    expect(subPosts).toContain('transport . hébergement')
    expect(subPosts).toContain('transport . voiture')
    expect(subPosts).not.toContain('transport . train déplacements pro')
  })

  it('extracts sub-posts from a category defined through variations (DT)', () => {
    const subPosts = getSubPostKeys(mipModel, 'DT')

    expect(subPosts).toContain('DT . voiture')
    expect(subPosts).toContain('DT . train')
    expect(subPosts).toContain('DT . transports commun')
  })

  it('ignores sum entries that do not match an existing rule', () => {
    const model = {
      poste: { somme: ['existant', 'fantôme'] },
      'poste . existant': { titre: 'Existant' },
    } as RawRules

    expect(getSubPostKeys(model, 'poste')).toEqual(['poste . existant'])
    expect(getSubPostKeys(model, 'inconnu')).toEqual([])
  })
})

describe('getSubPostLabel', () => {
  it('falls back to the rule name when the rule has no title', () => {
    expect(getSubPostLabel(mipModel, 'transport . avion')).toEqual({ titre: 'avion', icones: '✈️' })
    expect(getSubPostLabel(mipModel, 'transport . hébergement')).toEqual({ titre: 'Hébergement', icones: '🏨' })
  })
})

describe('parseMarkdownLinks', () => {
  it('splits a description into text and link segments', () => {
    expect(parseMarkdownLinks("C'est sur [SNCF Connect](https://www.sncf-connect.com/) !")).toEqual([
      { type: 'text', content: "C'est sur " },
      { type: 'link', content: 'SNCF Connect', href: 'https://www.sncf-connect.com/' },
      { type: 'text', content: ' !' },
    ])
  })

  it('returns a single text segment when there is no link', () => {
    expect(parseMarkdownLinks('Pas de lien ici')).toEqual([{ type: 'text', content: 'Pas de lien ici' }])
  })
})

describe('completion screen pedagogy evaluation', () => {
  it('ranks pedagogy rules by footprint and evaluates their action savings', () => {
    const engine = createMipEngineWithoutDefaults(mipModel).setSituation({
      'DT . filtrage': 1,
      'DT . voiture . présent': 'oui',
      'DT . voiture . km': 100,
      'DT . voiture . voyageurs': 1,
      'alimentation . plats . végétalien . nombre': 0,
      'alimentation . plats . végétarien . nombre': 0,
      'alimentation . plats . viande blanche . nombre': 3,
      'alimentation . plats . viande rouge . nombre': 2,
    })

    const dtVoitureValue = evaluateRuleValue(engine, DT_VOITURE_PEDAGOGY_KEY)
    expect(typeof dtVoitureValue).toBe('number')
    expect(dtVoitureValue as number).toBeGreaterThan(0)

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
