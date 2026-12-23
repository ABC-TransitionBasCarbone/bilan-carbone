import type { InformationContent } from '@/lib/publicodes/mip-rules'
import type { CategoryResult, SurveyItem } from '@/types/survey.types'

export interface ActionResult extends SurveyItem {
  description: string
  savingsKg: number
}

export interface PedagogySectionResult extends SurveyItem {
  valueKg: number
  actions: ActionResult[]
  informations: InformationContent[]
}

export interface SubPostResult extends SurveyItem {
  valueKg: number
}

export interface CategoryWithSubPosts extends CategoryResult {
  subPosts: SubPostResult[]
}
