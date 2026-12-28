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
import type { Situation as StoredSituation } from '@abc-transitionbascarbone/common/db'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { useTranslations } from 'next-intl'
import Engine, { Situation } from 'publicodes'
import { useCallback, useEffect, useMemo, useState } from 'react'

interface UsePublicodesResultsReturn extends BaseResultsBySite {
  isLoading: boolean
  error: string | null
  refresh: () => void
}

const getSituationsBySiteId = (
  situations: Pick<StoredSituation, 'studySiteId' | 'situation'>[],
): Record<string, Situation<string>> =>
  situations.reduce<Record<string, Situation<string>>>((acc, situation) => {
    if (situation.situation) {
      acc[situation.studySiteId] = situation.situation as Situation<string>
    }
    return acc
  }, {})

const computeResultsFromConfig = (
  engine: Engine,
  situation: Situation<string>,
  config: SimplifiedPublicodesConfig,
  tPost: (key: string) => string,
  environment: Environment,
): BaseResultsByPost[] => {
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

export const usePublicodesResults = (
  study: FullStudy,
  studySite: string | 'all',
  environment: Environment,
  initialSituations?: Pick<StoredSituation, 'studySiteId' | 'situation'>[],
): UsePublicodesResultsReturn => {
  const tPost = useTranslations('emissionFactors.post')
  const [fetchedSituationsBySiteId, setFetchedSituationsBySiteId] = useState<Record<string, Situation<string>>>({})
  const effectiveSituationsBySiteId = useMemo(
    () => (initialSituations === undefined ? fetchedSituationsBySiteId : getSituationsBySiteId(initialSituations)),
    [initialSituations, fetchedSituationsBySiteId],
  )
  const [isLoading, setIsLoading] = useState(initialSituations === undefined)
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
    if (initialSituations !== undefined) {
      return
    }

    const load = async () => {
      if (studySiteIds.length === 0 || !config) {
        setIsLoading(false)
        return
      }

      try {
        setIsLoading(true)
        setError(null)

        const result = await loadSituations(study.id, studySiteIds)
        if (!result.success) {
          throw new Error(result.errorMessage || 'Failed to load situations')
        }

        setFetchedSituationsBySiteId(getSituationsBySiteId(result.data ?? []))
        setIsLoading(false)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load situations')
        setIsLoading(false)
      }
    }
    load()
  }, [study.id, studySiteIdsKey, config, refreshTrigger, initialSituations, studySiteIds])

  const results = useMemo(() => {
    if (!config || Object.keys(effectiveSituationsBySiteId).length === 0) {
      return { aggregated: [], bySite: {} }
    }
    return computeResultsForAllSitesFromSituations(effectiveSituationsBySiteId, config, tPost, environment)
  }, [config, effectiveSituationsBySiteId, tPost, environment])

  return { ...results, isLoading, error, refresh }
}
