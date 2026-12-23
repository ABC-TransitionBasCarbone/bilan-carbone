'use client'

import PartnerLogos from '@/components/survey/PartnerLogos'
import FootprintBanner from '@/components/survey/completion/FootprintBanner'
import KeyActionsSection from '@/components/survey/completion/KeyActionsSection'
import SummarySection from '@/components/survey/completion/SummarySection'
import TopCategoriesSection from '@/components/survey/completion/TopCategoriesSection'
import TransitionEncart from '@/components/survey/completion/TransitionEncart'
import { CategoryWithSubPosts, PedagogySectionResult } from '@/components/survey/completion/types'
import { clearSurveyState, loadSurveyState } from '@/components/survey/surveyStateStorage'
import { useMipPublicodes } from '@/lib/publicodes/MipPublicodesProvider'
import {
  createMipEngineWithoutDefaults,
  getSurveyCategoryKeysFromRawRules,
  type RawRules,
} from '@/lib/publicodes/mip-engine'
import {
  getInformationContent,
  getInformationLinks,
  getPedagogyRules,
  getSubPostKeys,
  getSubPostLabel,
} from '@/lib/publicodes/mip-rules'
import type { CategoryResult } from '@/types/survey.types'
import { normalizeSituation, type MipSimulationState } from '@/utils/survey'
import { evaluateRuleValue, safeEvaluate } from '@abc-transitionbascarbone/common/publicodes/utils'
import { getPositiveNodeValue } from '@abc-transitionbascarbone/common/utils/number'
import {
  getTrajectoryReductionRates,
  InvalidTrajectoryReductionRatesError,
  type ReductionRates,
} from '@abc-transitionbascarbone/common/utils/trajectory'
import { Refresh } from '@mui/icons-material'
import { Button, Container, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo } from 'react'
import styles from './SurveyCompletion.module.css'

const TOP_PEDAGOGY_SECTIONS_COUNT = 3
const TRAJECTORY_INFORMATION_KEY = 'informations regionales . encart trajectoire personalisé'

const getCompletionReductionRates = (model: RawRules): ReductionRates | undefined => {
  try {
    return getTrajectoryReductionRates(model, TRAJECTORY_INFORMATION_KEY) ?? undefined
  } catch (error) {
    if (!(error instanceof InvalidTrajectoryReductionRatesError)) {
      throw error
    }

    console.error('SurveyCompletion: invalid trajectory reduction rates; using defaults', {
      informationKey: TRAJECTORY_INFORMATION_KEY,
    })
    return undefined
  }
}

type ModelRule = {
  titre?: string
  icônes?: string
  description?: string
  somme?: Array<string | number>
}

interface Props {
  model: RawRules
  restoreFromStorage?: boolean
}

const SurveyCompletion = ({ model, restoreFromStorage = false }: Props) => {
  const t = useTranslations('survey.completion')
  const { surveyId, simulation, updateSimulation } = useMipPublicodes()
  const { situation } = simulation
  const router = useRouter()

  useEffect(() => {
    if (!restoreFromStorage) {
      return
    }
    const savedSituation = normalizeSituation(loadSurveyState<MipSimulationState>(surveyId)?.situation)
    if (savedSituation) {
      updateSimulation({ situation: savedSituation })
      return
    }
  }, [restoreFromStorage, updateSimulation, surveyId])

  const resultEngine = useMemo(() => createMipEngineWithoutDefaults(model).setSituation(situation), [model, situation])
  const totalKgFromBilan = getPositiveNodeValue(safeEvaluate(resultEngine, 'bilan'))
  const categoryKeys = useMemo(() => getSurveyCategoryKeysFromRawRules(model), [model])
  const pedagogyRules = useMemo(() => getPedagogyRules(model), [model])
  const trajectoryReductionRates = useMemo(() => getCompletionReductionRates(model), [model])
  const actionEngine = useMemo(
    () =>
      createMipEngineWithoutDefaults(
        model,
        pedagogyRules.flatMap((rule) => rule.actionKeys),
      ).setSituation(situation),
    [model, pedagogyRules, situation],
  )

  const categories = useMemo<CategoryResult[]>(() => {
    return categoryKeys
      .map((key) => {
        const rule = model?.[key] as ModelRule | undefined
        let valueKg = 0
        try {
          valueKg = getPositiveNodeValue(resultEngine.evaluate(key).nodeValue)
        } catch {}
        return {
          key,
          titre: rule?.titre ?? key,
          icones: rule?.icônes ?? '',
          valueKg,
        }
      })
      .sort((a, b) => b.valueKg - a.valueKg)
  }, [categoryKeys, model, resultEngine])

  const totalKgFromCategories = categories.reduce((sum, category) => sum + category.valueKg, 0)
  const totalKg = totalKgFromBilan > 0 ? totalKgFromBilan : totalKgFromCategories

  const pedagogySections = useMemo<PedagogySectionResult[]>(() => {
    return pedagogyRules
      .map((rule) => ({
        rule,
        valueKg: getPositiveNodeValue(evaluateRuleValue(resultEngine, rule.key)),
      }))
      .filter(({ valueKg }) => valueKg > 0)
      .sort((a, b) => b.valueKg - a.valueKg)
      .slice(0, TOP_PEDAGOGY_SECTIONS_COUNT)
      .map(({ rule, valueKg }) => ({
        key: rule.key,
        titre: rule.titre,
        icones: rule.icones,
        valueKg,
        actions: rule.actionKeys
          .map((actionKey) => {
            const actionRule = model?.[actionKey] as (ModelRule & Record<string, unknown>) | undefined
            return {
              key: actionKey,
              titre: actionRule?.titre ?? actionKey,
              icones: actionRule?.icônes ?? '',
              description: typeof actionRule?.description === 'string' ? actionRule.description : '',
              liens: getInformationLinks(actionRule?.liens, actionKey),
              savingsKg: getPositiveNodeValue(evaluateRuleValue(actionEngine, actionKey)),
            }
          })
          .filter((action) => action.savingsKg > 0)
          .sort((a, b) => b.savingsKg - a.savingsKg),
        informations: rule.informationKeys
          .map((informationKey) => getInformationContent(model, informationKey))
          .filter((information): information is NonNullable<typeof information> => information !== null),
      }))
  }, [actionEngine, model, pedagogyRules, resultEngine])

  const summaryCategories = useMemo<CategoryWithSubPosts[]>(() => {
    return categories.map((category) => ({
      ...category,
      subPosts: getSubPostKeys(resultEngine, category.key)
        .map((key) => ({
          key,
          ...getSubPostLabel(model, key),
          valueKg: getPositiveNodeValue(evaluateRuleValue(resultEngine, key)),
        }))
        .filter((subPost) => subPost.valueKg > 0)
        .sort((a, b) => b.valueKg - a.valueKg),
    }))
  }, [categories, model, resultEngine])

  const handleRestart = () => {
    clearSurveyState(surveyId)
    router.replace(`/${surveyId}/survey`)
  }

  return (
    <div className={styles.scrollWrapper}>
      <Container maxWidth="lg" className={`${styles.page} pt2`}>
        <Typography component="h1" variant="h4" className={styles.pageTitle}>
          {t('title')}
        </Typography>
        <FootprintBanner totalKg={totalKg} />
        <TransitionEncart
          totalKg={totalKg}
          information={getInformationContent(model, TRAJECTORY_INFORMATION_KEY)}
          reductionRates={trajectoryReductionRates}
        />
        <TopCategoriesSection topCategories={pedagogySections} />
        <KeyActionsSection sections={pedagogySections} totalKg={totalKg} />

        <SummarySection categories={summaryCategories} totalKg={totalKg} />

        <div className="justify-center wrap gapped075 mt1">
          <Button variant="outlined" startIcon={<Refresh />} onClick={handleRestart}>
            {t('restart')}
          </Button>
        </div>
        <div className="mt2">
          <PartnerLogos />
        </div>
      </Container>
    </div>
  )
}

export default SurveyCompletion
