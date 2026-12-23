import type { InformationContent, InformationLinks } from '@/lib/publicodes/mip-rules'
import type { CategoryResult } from '@/types/survey.types'

export interface ActionResult {
  key: string
  titre: string
  icones: string
  description: string
  liens?: InformationLinks
  savingsKg: number
}

export interface PedagogySectionResult {
  key: string
  titre: string
  icones: string
  valueKg: number
  actions: ActionResult[]
  informations: InformationContent[]
}

export interface SubPostResult {
  key: string
  titre: string
  icones: string
  valueKg: number
}

export interface CategoryWithSubPosts extends CategoryResult {
  subPosts: SubPostResult[]
}
