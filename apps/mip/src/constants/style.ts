import categoryColors from './category-colors.json'

export const CATEGORY_COLORS: Record<string, string> = categoryColors

export const getCategoryColor = (category: string): string =>
  CATEGORY_COLORS[Object.hasOwn(CATEGORY_COLORS, category) ? category : 'total']
