import { getRuleCategoryKey } from '@abc-transitionbascarbone/common/publicodes/form/utils'
import { getFormQuestions, getNextQuestion, getStableQuestionOrder, sortQuestions } from './mip-rules'
import { useMipPublicodes } from './MipPublicodesProvider'

export const useMipForm = () => {
  const { engine, meta, simulation, currentQuestion, setCurrentQuestion, updateSimulation } = useMipPublicodes()
  const { remainingQuestions: sortedRemaining, relevantQuestions: sortedRelevant } = getFormQuestions(
    engine,
    meta,
    simulation.foldedSteps,
  )
  const questionIndex = new Map(simulation.questionOrder.map((question, index) => [question, index]))
  const sortByQuestionOrder = (questions: string[]) =>
    [...questions].sort(
      (a, b) => (questionIndex.get(a) ?? Number.MAX_SAFE_INTEGER) - (questionIndex.get(b) ?? Number.MAX_SAFE_INTEGER),
    )
  const remainingQuestions = sortByQuestionOrder(sortedRemaining)
  const relevantQuestions = sortByQuestionOrder(sortedRelevant)
  const activeQuestion =
    currentQuestion && relevantQuestions.includes(currentQuestion)
      ? currentQuestion
      : (remainingQuestions[0] ?? relevantQuestions[relevantQuestions.length - 1] ?? null)
  const currentIndex = activeQuestion ? relevantQuestions.indexOf(activeQuestion) : -1
  const currentCategory = activeQuestion ? getRuleCategoryKey(activeQuestion) : null
  const categoryQuestions = currentCategory
    ? relevantQuestions.filter((question) => getRuleCategoryKey(question) === currentCategory)
    : []
  const progression = currentIndex >= 0 ? Math.round(((currentIndex + 1) / relevantQuestions.length) * 100) : 0
  const foldedSteps = activeQuestion
    ? [...new Set([...simulation.foldedSteps, activeQuestion])]
    : simulation.foldedSteps

  const getNextQuestionForSituation = (situation?: typeof simulation.situation) => {
    const questionEngine = situation ? engine.shallowCopy().setSituation(situation) : engine
    const questions = getFormQuestions(questionEngine, meta, foldedSteps)
    const availableQuestions = [...new Set([...questions.relevantQuestions, ...questions.remainingQuestions])]
    const questionOrder = getStableQuestionOrder(
      simulation.questionOrder,
      activeQuestion,
      availableQuestions,
      sortQuestions(questionEngine, availableQuestions, meta, questions.missingVariables),
      meta.mosaicChildrenWithParent,
    )
    return getNextQuestion(activeQuestion, questionOrder)
  }

  const goToNextQuestion = (situation?: typeof simulation.situation) => {
    const nextQuestion = getNextQuestionForSituation(situation)
    updateSimulation({ ...(situation && { situation }), foldedSteps, progression })
    if (nextQuestion) {
      setCurrentQuestion(nextQuestion)
    }
  }

  const getSkippedSituation = () => {
    const clearedSituation = { ...simulation.situation }
    const keysToClear = activeQuestion ? [...(meta.mosaicChildrenWithParent[activeQuestion] ?? []), activeQuestion] : []
    for (const key of keysToClear) {
      delete clearedSituation[key]
    }
    return clearedSituation
  }

  const foldCurrentQuestion = () => updateSimulation({ situation: getSkippedSituation(), foldedSteps, progression })
  const getNextQuestionAfterSkip = () => getNextQuestionForSituation(getSkippedSituation())
  const skipCurrentQuestion = () => goToNextQuestion(getSkippedSituation())

  const goToPreviousQuestion = () => {
    const previousQuestion = relevantQuestions[currentIndex - 1]
    if (previousQuestion) {
      setCurrentQuestion(previousQuestion)
      updateSimulation({ progression })
    }
  }

  return {
    remainingQuestions,
    relevantQuestions,
    currentQuestion: activeQuestion,
    currentCategory,
    progression,
    firstQuestionOfCategory: categoryQuestions[0] ?? null,
    lastQuestionOfCategory: categoryQuestions[categoryQuestions.length - 1] ?? null,
    isFirstQuestionOfCategory: activeQuestion !== null && activeQuestion === categoryQuestions[0],
    goToNextQuestion,
    foldCurrentQuestion,
    getNextQuestionAfterSkip,
    skipCurrentQuestion,
    goToPreviousQuestion,
  }
}
