'use server'

import { getSituationByStudySite, getSituationsByStudySites, upsertSituation } from '@/db/situation'
import { getStudyById } from '@/db/study'
import { ListLayoutSituations } from '@/lib/publicodes/context'
import { withServerResponse } from '@/utils/serverResponse'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import type { InputJsonValue } from '@prisma/client/runtime/client'
import { Situation } from 'publicodes'
import { dbActualizedAuth } from '../auth'
import { canSaveSituationOnStudy } from '../permissions/situation'
import { hasReadAccessOnStudy } from '../permissions/study'

const checkStudySitesReadAccess = async (studyId: string, studySiteIds: string[]) => {
  const session = await dbActualizedAuth()
  if (!session?.user || !(await hasReadAccessOnStudy(studyId, session))) {
    console.error('checkStudySitesReadAccess: user not authorized', { studyId, accountId: session?.user?.accountId })
    throw new Error(NOT_AUTHORIZED)
  }

  const study = await getStudyById(studyId, session.user.organizationVersionId)
  if (!study || studySiteIds.some((siteId) => !study.sites.some((site) => site.id === siteId))) {
    console.error('checkStudySitesReadAccess: site not in study', { studyId, studySiteIds })
    throw new Error(NOT_AUTHORIZED)
  }
}

export const loadMappedSituation = async (studyId: string, studySiteId: string, mapping: Record<string, string>) =>
  withServerResponse('loadMappedSituation', async () => {
    const situationRes = await loadSituation(studyId, studySiteId)
    const mappedSituation: Record<string, string | number | boolean> = {}

    if (situationRes.success && situationRes.data && situationRes.data.situation) {
      for (const [situationKey, mappedKey] of Object.entries(mapping)) {
        mappedSituation[mappedKey] = (situationRes.data.situation as Record<string, string | number | boolean>)[
          situationKey
        ]
      }
    }
    return mappedSituation
  })

export const loadSituation = async (studyId: string, studySiteId: string) =>
  withServerResponse('getSituationFromDB', async () => {
    await checkStudySitesReadAccess(studyId, [studySiteId])
    return await getSituationByStudySite(studySiteId)
  })

export const loadSituations = async (studyId: string, studySiteIds: string[]) =>
  withServerResponse('getSituationsFromDB', async () => {
    await checkStudySitesReadAccess(studyId, studySiteIds)
    return await getSituationsByStudySites(studySiteIds)
  })

export const saveSituation = async (
  studyId: string,
  studySiteId: string,
  situation: Situation<string>,
  listLayoutSituations: ListLayoutSituations<string>,
  modelVersion: string,
) =>
  withServerResponse('saveSituation', async () => {
    const session = await dbActualizedAuth()
    if (!session || !session.user) {
      console.error('saveSituation: no session', studyId)
      throw new Error(NOT_AUTHORIZED)
    }

    const study = await getStudyById(studyId, session.user.organizationVersionId)
    const studySite = study?.sites.find((site) => site.id === studySiteId)
    if (!study || !studySite) {
      console.error('saveSituation: study or studySite not found', studyId, studySiteId)
      throw new Error(NOT_AUTHORIZED)
    }

    const canSaveSituation = await canSaveSituationOnStudy(studyId, study, session)
    if (!canSaveSituation) {
      console.error('saveSituation: user not authorized', session.user.accountId, studyId)
      throw new Error(NOT_AUTHORIZED)
    }

    return await upsertSituation(
      studySiteId,
      situation as InputJsonValue,
      listLayoutSituations as InputJsonValue,
      modelVersion,
    )
  })
