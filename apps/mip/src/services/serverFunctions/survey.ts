'use server'

import { CATEGORY_COLORS } from '@/constants/style'
import { createResponse } from '@/db/campaign'
import { getSurveyCampaignForExport, getSurveyCampaignForResults } from '@/db/survey'
import {
  createMipEngineWithoutDefaults,
  getSurveyCategoryKeysFromRawRules,
  RawRules,
} from '@/lib/publicodes/mip-engine'
import { dbActualizedAuth } from '@/services/auth'
import { EmissionCategory, EntityFilterResult, SurveyResults } from '@/types/results.types'
import { getEntityFilterDefsFromModel as getEntityFilterDefsFromModelFromUtil } from '@/utils/entityFilter'
import { withServerResponse } from '@/utils/serverResponse'
import {
  buildEntityFilterResults,
  computeAggregatesForSituations,
  createEmptyCategories,
  parseMipSimulationState,
  resolveKeyStatsRules,
} from '@/utils/survey'
import { buildSurveyResponsesXlsx } from '@/utils/surveyXlsx'
import { isAdmin } from '@/utils/user'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { sanitizeFileName } from '@abc-transitionbascarbone/common/utils/csv'
import { Situation } from 'publicodes'

export const getEntityFilterDefsFromModel = async (rules: RawRules) => getEntityFilterDefsFromModelFromUtil(rules)

export const createSurveyResponse = async (campaignId: string, answers: string) =>
  withServerResponse('createSurveyResponse', async () => {
    await createResponse({
      answers,
      campaign: { connect: { id: campaignId } },
    })
  })

export const getSurveyResults = async (campaignId: string): Promise<SurveyResults | null> => {
  const session = await dbActualizedAuth()
  if (!session?.user) {
    return null
  }

  const canAccessAllOrganizationCampaigns = isAdmin(session.user.role)
  const canAccessEntityFilter = isAdmin(session.user.role)

  const campaign = await getSurveyCampaignForResults({
    campaignId,
    organizationVersionMipId: session.user.organizationVersionMipId,
    canAccessAllOrganizationCampaigns,
    accountMipId: session.user.accountMipId,
  })

  if (!campaign) {
    return null
  }

  const responses = campaign.responses
  const totalRespondents = responses.length
  const modelRules = campaign.modelCampaign.model as RawRules
  const keyStatsRules = resolveKeyStatsRules(modelRules)
  const categoryKeys = getSurveyCategoryKeysFromRawRules(modelRules)
  const entityFilterDefs = canAccessEntityFilter ? await getEntityFilterDefsFromModel(modelRules) : []

  const emptyCategories: EmissionCategory[] = createEmptyCategories(categoryKeys)

  if (totalRespondents === 0) {
    const emptyEntityFilters: EntityFilterResult[] = [
      { id: 'all', name: 'Tous', totalRespondents: 0, averageFootprint: 0, categories: emptyCategories, keyStats: [] },
      ...entityFilterDefs.map(({ name, value }) => ({
        id: String(value),
        name,
        totalRespondents: 0,
        averageFootprint: 0,
        categories: emptyCategories,
        keyStats: [],
      })),
    ]
    return {
      surveyId: campaignId,
      totalRespondents: 0,
      averageFootprint: 0,
      categories: emptyCategories,
      entities: canAccessEntityFilter ? emptyEntityFilters : [],
      comments: [],
      keyStats: [],
    }
  }

  const engine = createMipEngineWithoutDefaults(modelRules)
  const situations: Situation<string>[] = responses.map((response) => {
    return parseMipSimulationState(response.answers).situation
  })

  const { averageFootprint, categories, keyStats } = computeAggregatesForSituations(
    engine,
    situations,
    categoryKeys,
    emptyCategories,
    keyStatsRules,
  )

  return {
    surveyId: campaignId,
    totalRespondents,
    averageFootprint,
    categories,
    entities: canAccessEntityFilter
      ? buildEntityFilterResults(situations, entityFilterDefs, engine, categoryKeys, emptyCategories, keyStatsRules)
      : [],
    comments: [],
    keyStats,
  }
}

export const exportSurveyResponsesToXlsx = async (campaignId: string, colors?: unknown) =>
  withServerResponse('exportSurveyResponsesToXlsx', async () => {
    const session = await dbActualizedAuth()
    if (!session?.user) {
      console.error('exportSurveyResponsesToXlsx: unauthorized access', { campaignId })
      throw new Error(NOT_AUTHORIZED)
    }

    const canAccessAllOrganizationCampaigns = isAdmin(session.user.role)

    const campaign = await getSurveyCampaignForExport({
      campaignId,
      organizationVersionMipId: session.user.organizationVersionMipId,
      canAccessAllOrganizationCampaigns,
      accountMipId: session.user.accountMipId,
    })

    if (!campaign) {
      throw new Error('Campaign not found')
    }

    const model = (campaign.modelCampaign.organizationVersionMip?.modelCampaign?.model ??
      campaign.modelCampaign.model) as RawRules
    const xlsxContent = await buildSurveyResponsesXlsx(model, campaign.responses, colors ?? CATEGORY_COLORS)

    const safeCampaignName = sanitizeFileName(campaign.name.trim())
    return {
      fileName: `${safeCampaignName || 'campagne'}-reponses-utilisateurs.xlsx`,
      xlsxContent,
    }
  })
