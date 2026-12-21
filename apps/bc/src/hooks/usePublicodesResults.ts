'use client'

import type { FullStudy } from '@/db/study'
import { EnvironmentWithSimplifiedStudies } from '@/services/permissions/environment'
import type { BaseResultsByPost } from '@/services/posts'
import {
  getSimplifiedPublicodesConfig,
  type SimplifiedPublicodesConfig,
} from '@/services/publicodes/simplifiedPublicodesConfig'
import { aggregateBaseResultsByPost, computeBaseResultsByPostFromEngine } from '@/services/results/publicodes'
import { loadSituations } from '@/services/serverFunctions/situation'
import type { BaseResultsBySite } from '@/types/study.types'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { useTranslations } from 'next-intl'
import Engine, { Situation } from 'publicodes'
import { useCallback, useEffect, useMemo, useState } from 'react'

interface UsePublicodesResultsReturn extends BaseResultsBySite {
  isLoading: boolean
  error: string | null
  refresh: () => void
}

function computeResultsFromConfig(
  engine: Engine,
  situation: Situation<string>,
  config: SimplifiedPublicodesConfig,
  tPost: (key: string) => string,
  environment: Environment,
): BaseResultsByPost[] {
  const engineCopy = engine.shallowCopy()
  engineCopy.setSituation(situation)
  return computeBaseResultsByPostFromEngine(
    engineCopy,
    config.posts,
    config.subPostsByPost,
    tPost,
    config.getPostRuleName,
    config.getSubPostRuleName,
    environment,
  )
}

const computeResultsForAllSitesFromSituations = (
  situations: Record<string, Situation<string>>,
  config: SimplifiedPublicodesConfig,
  tPost: (key: string) => string,
  environment: Environment,
): BaseResultsBySite => {
  const engine = config.getEngine()
  const bySite = Object.entries(situations).reduce(
    (bySite, [siteId, situation]) => {
      bySite[siteId] = computeResultsFromConfig(engine, situation, config, tPost, environment)
      return bySite
    },
    {} as Record<string, BaseResultsByPost[]>,
  )

  return {
    aggregated: aggregateBaseResultsByPost(Object.values(bySite)),
    bySite,
  }
}

export function usePublicodesResults(
  study: FullStudy,
  studySite: string | 'all',
  environment: Environment,
  skipAuthCheck = false,
): UsePublicodesResultsReturn {
  const tPost = useTranslations('emissionFactors.post')
  const [situationBySiteId, setSituationsBySiteId] = useState<Record<string, Situation<string>>>({})
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const config = useMemo(
    () => getSimplifiedPublicodesConfig(environment as EnvironmentWithSimplifiedStudies, study.subPostsConfigVersion),
    [environment, study.subPostsConfigVersion],
  )

  const studySiteIds = useMemo(() => {
    if (studySite === 'all') {
      return study.sites.map((s) => s.id).toSorted()
    }
    return [studySite]
  }, [study.sites, studySite])

  const studySiteIdsKey = useMemo(() => studySiteIds.join(','), [studySiteIds])

  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const refresh = useCallback(() => setRefreshTrigger((t) => t + 1), [])

  useEffect(() => {
    const load = async () => {
      if (studySiteIds.length === 0 || !config) {
        setIsLoading(false)
        return
      }

      try {
        setIsLoading(true)
        setError(null)

        const result = await loadSituations(study.id, studySiteIds, skipAuthCheck)
        if (!result.success) {
          throw new Error(result.errorMessage || 'Failed to load situations')
        }

        const loadedSituationBySiteId = (result.data ?? []).reduce(
          (acc, situation) => {
            if (situation.situation) {
              acc[situation.studySiteId] = situation.situation as Situation<string>
            }
            return acc
          },
          {} as Record<string, Situation<string>>,
        )

        setSituationsBySiteId(loadedSituationBySiteId)
        setIsLoading(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load situations')
        setIsLoading(false)
      }
    }
    load()
  }, [study.id, studySiteIdsKey, config, refreshTrigger])

  const results = useMemo(() => {
    if (!config || Object.keys(situationBySiteId).length === 0) {
      return { aggregated: [], bySite: {} }
    }
    return computeResultsForAllSitesFromSituations(situationBySiteId, config, tPost, environment)
  }, [config, situationBySiteId, tPost])

  return { ...results, isLoading, error, refresh }
}
