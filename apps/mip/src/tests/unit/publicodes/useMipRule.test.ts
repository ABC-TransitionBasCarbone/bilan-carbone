import { createMipEngine } from '@/lib/publicodes/mip-engine'
import { getFormQuestions, getRulesMeta, getStableQuestionOrder } from '@/lib/publicodes/mip-rules'
import { useMipPublicodes } from '@/lib/publicodes/MipPublicodesProvider'
import { useMipForm } from '@/lib/publicodes/useMipForm'
import { useMipRule } from '@/lib/publicodes/useMipRule'
import { MipSimulationState } from '@/utils/survey'
import { beforeEach, describe, expect, it } from '@jest/globals'
import seedModel from '../../../../prisma/seed/co2-model.FR-lang.fr-opti.json'

jest.mock('@/lib/publicodes/MipPublicodesProvider', () => ({
  useMipPublicodes: () => mockPublicodes,
}))

let mockPublicodes: Pick<
  ReturnType<typeof useMipPublicodes>,
  | 'engine'
  | 'meta'
  | 'simulation'
  | 'currentQuestion'
  | 'setCurrentQuestion'
  | 'updateSimulation'
  | 'safeEvaluate'
  | 'safeGetRule'
>

const voiture = 'DT . voiture . présent'
const train = 'DT . train . présent'

describe('MIP answer updates', () => {
  beforeEach(() => {
    const engine = createMipEngine({
      bilan: { somme: ['DT', 'alimentation'] },
      DT: {
        question: 'Transport ?',
        somme: ['voiture', 'train'],
        mosaique: { type: 'selection', options: ['voiture . présent', 'train . présent'] },
      },
      'DT . voiture': { 'applicable si': 'présent', valeur: 'km' },
      [voiture]: { question: 'Voiture ?', 'par défaut': 'non' },
      'DT . voiture . km': { question: 'Distance voiture ?', 'par défaut': 100 },
      'DT . train': { 'applicable si': 'présent', valeur: 'km' },
      [train]: { question: 'Train ?', 'par défaut': 'non' },
      'DT . train . km': { question: 'Distance train ?', 'par défaut': 100 },
      alimentation: { question: 'Repas ?', 'par défaut': 5 },
    })
    const situation = { [voiture]: 'oui', [train]: 'oui', alimentation: 3 }
    engine.setSituation(situation)
    mockPublicodes = {
      engine,
      meta: getRulesMeta(engine),
      simulation: { situation, foldedSteps: [], actionChoices: {}, progression: 0, questionOrder: [] },
      currentQuestion: 'DT',
      setCurrentQuestion: jest.fn(),
      updateSimulation: jest.fn((updates: Partial<MipSimulationState>) => {
        if (updates.situation) {
          mockPublicodes.engine.setSituation(updates.situation)
        }
      }),
      safeEvaluate: (ruleName) => engine.evaluate(ruleName),
      safeGetRule: (ruleName) => engine.getParsedRules()[ruleName],
    }
  })

  it('clears every selected mosaic option without overwriting earlier answers or advancing', () => {
    const rule = useMipRule('DT')
    rule.setValue(false, voiture)
    rule.setValue(false, train)

    expect(mockPublicodes.engine.getSituation()).toEqual({ [voiture]: 'non', [train]: 'non', alimentation: 3 })
    expect(mockPublicodes.setCurrentQuestion).not.toHaveBeenCalled()
    expect(getFormQuestions(mockPublicodes.engine, mockPublicodes.meta, []).relevantQuestions).toEqual([
      'DT',
      'alimentation',
    ])
  })

  it('navigates to same-car after skipping the professional distance', () => {
    const engine = createMipEngine(seedModel)
    const meta = getRulesMeta(engine)
    engine.setSituation({
      'DT . voiture . présent': 'oui',
      'DT . voiture . utilisateur': "'propriétaire'",
      'transport . voiture . présent': 'oui',
    })
    mockPublicodes.engine = engine
    mockPublicodes.meta = meta
    mockPublicodes.currentQuestion = 'transport . voiture . km'
    mockPublicodes.simulation.foldedSteps = ['DT . voiture . km']
    mockPublicodes.simulation.questionOrder = getFormQuestions(engine, meta, ['DT . voiture . km']).relevantQuestions

    useMipForm().goToNextQuestion()

    expect(mockPublicodes.setCurrentQuestion).toHaveBeenCalledWith('transport . voiture . meme voiture')
  })

  it('can skip a defaulted car motorization choice', () => {
    const engine = createMipEngine(seedModel)
    const meta = getRulesMeta(engine)
    engine.setSituation({
      'DT . voiture . présent': 'oui',
      'DT . voiture . utilisateur': "'propriétaire'",
      'transport . voiture . présent': 'oui',
      'transport . voiture . meme voiture': 'non',
    })
    mockPublicodes.engine = engine
    mockPublicodes.meta = meta
    mockPublicodes.currentQuestion = 'transport . voiture . motorisation'
    mockPublicodes.simulation.foldedSteps = ['DT . voiture . km', 'transport . voiture . km']
    mockPublicodes.simulation.questionOrder = getFormQuestions(
      engine,
      meta,
      mockPublicodes.simulation.foldedSteps,
    ).relevantQuestions

    useMipForm().goToNextQuestion()

    expect(mockPublicodes.updateSimulation).toHaveBeenCalled()
    expect(mockPublicodes.setCurrentQuestion).toHaveBeenCalled()
    expect(mockPublicodes.setCurrentQuestion).not.toHaveBeenCalledWith('transport . voiture . motorisation')
  })

  it('uses the model default after skipping and keeps the skip after going back', () => {
    const model = {
      bilan: { somme: ['DT', 'alimentation'] },
      DT: { somme: ['voiture'] },
      'DT . voiture': { question: 'Distance voiture ?', 'par défaut': 100 },
      alimentation: { question: 'Nombre de repas ?', 'par défaut': 5 },
    }
    const engine = createMipEngine(model)
    const meta = getRulesMeta(engine)
    const firstQuestion = 'DT . voiture'
    const secondQuestion = 'alimentation'
    mockPublicodes.engine = engine
    mockPublicodes.meta = meta
    mockPublicodes.currentQuestion = firstQuestion
    mockPublicodes.simulation.questionOrder = [firstQuestion, secondQuestion]
    mockPublicodes.simulation.foldedSteps = []
    engine.setSituation({ [firstQuestion]: 42 })
    mockPublicodes.simulation.situation = { [firstQuestion]: 42 }

    useMipForm().skipCurrentQuestion()

    expect(mockPublicodes.updateSimulation).toHaveBeenCalledTimes(1)
    expect(mockPublicodes.updateSimulation).toHaveBeenCalledWith(
      expect.objectContaining({
        situation: expect.not.objectContaining({ [firstQuestion]: 42 }),
        foldedSteps: [firstQuestion],
      }),
    )
    expect(engine.evaluate(firstQuestion).nodeValue).toBe(100)
    expect(mockPublicodes.setCurrentQuestion).toHaveBeenCalledWith(secondQuestion)

    mockPublicodes.currentQuestion = secondQuestion
    mockPublicodes.simulation.foldedSteps = [firstQuestion]
    useMipForm().goToPreviousQuestion()

    expect(mockPublicodes.setCurrentQuestion).toHaveBeenCalledWith(firstQuestion)
    expect(engine.getSituation()[firstQuestion]).toBeUndefined()
    expect(engine.evaluate(firstQuestion).nodeValue).toBe(100)

    const resumedEngine = createMipEngine(model)
    const resumedMeta = getRulesMeta(resumedEngine)
    expect(getFormQuestions(resumedEngine, resumedMeta, [firstQuestion]).relevantQuestions).toContain(firstQuestion)
    expect(resumedEngine.evaluate(firstQuestion).nodeValue).toBe(100)
  })

  it('clears an already answered car user value when skipped and preserves the skip on resume', () => {
    const engine = createMipEngine(seedModel)
    const meta = getRulesMeta(engine)
    const question = 'DT . voiture . utilisateur'
    engine.setSituation({
      'DT . voiture . présent': 'oui',
      'DT . voiture . km': 100,
      [question]: "'propriétaire'",
    })
    mockPublicodes.engine = engine
    mockPublicodes.meta = meta
    mockPublicodes.currentQuestion = question
    mockPublicodes.simulation = {
      situation: engine.getSituation(),
      foldedSteps: [],
      actionChoices: {},
      progression: 0,
      questionOrder: getFormQuestions(engine, meta, []).relevantQuestions,
    }

    useMipForm().skipCurrentQuestion()

    expect(mockPublicodes.updateSimulation).toHaveBeenCalledWith(
      expect.objectContaining({
        situation: expect.not.objectContaining({ [question]: "'propriétaire'" }),
        foldedSteps: [question],
      }),
    )
    expect(engine.getSituation()[question]).toBeUndefined()

    mockPublicodes.currentQuestion = 'DT . voiture . gabarit'
    mockPublicodes.simulation.foldedSteps = [question]
    mockPublicodes.simulation.situation = engine.getSituation()

    const resumedEngine = createMipEngine(seedModel)
    resumedEngine.setSituation(engine.getSituation())
    const resumedMeta = getRulesMeta(resumedEngine)
    expect(getFormQuestions(resumedEngine, resumedMeta, [question]).relevantQuestions).toContain(question)
  })

  it('folds a skipped question without advancing before an interstitial', () => {
    mockPublicodes.currentQuestion = 'DT'
    useMipForm().foldCurrentQuestion()

    expect(mockPublicodes.updateSimulation).toHaveBeenCalledTimes(1)
    expect(mockPublicodes.engine.getSituation()).toEqual({ alimentation: 3 })
    expect(mockPublicodes.setCurrentQuestion).not.toHaveBeenCalled()
  })

  it('navigates using the cleared answers when skipping a mosaic', () => {
    mockPublicodes.simulation.questionOrder = getFormQuestions(
      mockPublicodes.engine,
      mockPublicodes.meta,
      [],
    ).relevantQuestions

    const form = useMipForm()
    expect(form.relevantQuestions[1]).toBe('DT . voiture . km')
    expect(form.getNextQuestionAfterSkip()).toBe('alimentation')
    expect(mockPublicodes.engine.getSituation()).toEqual({ [voiture]: 'oui', [train]: 'oui', alimentation: 3 })
    expect(mockPublicodes.updateSimulation).not.toHaveBeenCalled()

    form.skipCurrentQuestion()

    expect(mockPublicodes.engine.getSituation()).toEqual({ alimentation: 3 })
    expect(mockPublicodes.setCurrentQuestion).toHaveBeenCalledWith('alimentation')
  })

  it('continues to the new category after folding a skipped mosaic', () => {
    mockPublicodes.simulation.questionOrder = getFormQuestions(
      mockPublicodes.engine,
      mockPublicodes.meta,
      [],
    ).relevantQuestions
    const form = useMipForm()
    expect(form.getNextQuestionAfterSkip()).toBe('alimentation')
    form.foldCurrentQuestion()
    expect(mockPublicodes.setCurrentQuestion).not.toHaveBeenCalled()

    mockPublicodes.simulation.situation = mockPublicodes.engine.getSituation()
    mockPublicodes.simulation.foldedSteps = ['DT']
    useMipForm().goToNextQuestion()
    expect(mockPublicodes.setCurrentQuestion).toHaveBeenCalledWith('alimentation')
  })

  it('detects the end after skipping the last relevant question', () => {
    mockPublicodes.currentQuestion = 'alimentation'
    mockPublicodes.simulation.questionOrder = getFormQuestions(
      mockPublicodes.engine,
      mockPublicodes.meta,
      [],
    ).relevantQuestions

    expect(useMipForm().getNextQuestionAfterSkip()).toBeNull()
    expect(mockPublicodes.updateSimulation).not.toHaveBeenCalled()
  })

  it('finds a new follow-up when skipping restores the default answer', () => {
    const engine = createMipEngine({
      bilan: { somme: ['DT'] },
      DT: { somme: ['distance'] },
      'DT . voiture': { question: 'Voiture ?', 'par défaut': 'oui' },
      'DT . distance': { question: 'Distance ?', 'applicable si': 'voiture', 'par défaut': 100 },
    })
    const situation = { 'DT . voiture': 'non' }
    engine.setSituation(situation)
    mockPublicodes.engine = engine
    mockPublicodes.meta = getRulesMeta(engine)
    mockPublicodes.currentQuestion = 'DT . voiture'
    mockPublicodes.simulation.situation = situation
    mockPublicodes.simulation.questionOrder = ['DT . voiture']

    const form = useMipForm()
    expect(form.relevantQuestions).toEqual(['DT . voiture'])
    expect(form.getNextQuestionAfterSkip()).toBe('DT . distance')
    form.skipCurrentQuestion()
    expect(mockPublicodes.setCurrentQuestion).toHaveBeenCalledWith('DT . distance')
  })

  it('keeps new mosaic follow-ups together after their parent and before the next category', () => {
    const { engine, meta } = mockPublicodes
    engine.setSituation({ alimentation: 3 })
    const previousOrder = getFormQuestions(engine, meta, []).relevantQuestions
    const rule = useMipRule('DT')
    rule.setValue(true, voiture)
    rule.setValue(true, train)
    const questions = getFormQuestions(engine, meta, [])

    expect(engine.getSituation()).toEqual({ alimentation: 3, [voiture]: 'oui', [train]: 'oui' })
    expect(
      getStableQuestionOrder(
        previousOrder,
        'DT',
        questions.relevantQuestions,
        questions.relevantQuestions,
        meta.mosaicChildrenWithParent,
      ),
    ).toEqual(['DT', 'DT . voiture . km', 'DT . train . km', 'alimentation'])
  })
})
