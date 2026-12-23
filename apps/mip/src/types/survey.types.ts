export interface SurveyItem {
  key: string
  titre: string
  icones: string
}

export interface CategoryResult extends SurveyItem {
  valueKg: number
}
