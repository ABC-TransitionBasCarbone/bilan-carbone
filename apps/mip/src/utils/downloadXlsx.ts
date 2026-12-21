import { CATEGORY_COLORS } from '@/constants/style'

export const getSurveyCategoryColors = (): Record<string, string> => {
  const styles = getComputedStyle(document.documentElement)
  return Object.fromEntries(
    Object.entries(CATEGORY_COLORS).map(([category, color]) => [
      category,
      styles
        .getPropertyValue(
          category === 'total' ? '--primary-600' : `--mip-category-${category.toLowerCase().replace('é', 'e')}`,
        )
        .trim() || color,
    ]),
  )
}
