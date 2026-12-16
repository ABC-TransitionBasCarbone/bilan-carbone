import categoryColors from './category-colors.json'

export const CATEGORY_COLORS: Record<string, string> = categoryColors

export const getCategoryCssColor = (category: string): string =>
  `var(--mip-category-${Object.hasOwn(CATEGORY_COLORS, category) ? category : 'total'})`
