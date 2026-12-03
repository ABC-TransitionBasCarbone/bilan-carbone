export interface CategoryResult {
  key: string
  titre: string
  icones: string
  valueKg: number
}

export interface ActionResult {
  key: string
  titre: string
  icones: string
  categoryKey: string
  savingsKg: number
}

export interface InformationResult {
  key: string
  titre: string
  description: string
  icones: string
}

export interface PedagogySectionResult {
  key: string
  titre: string
  icones: string
  valueKg: number
  actions: ActionResult[]
  informations: InformationResult[]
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
