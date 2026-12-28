import { getImpactCo2WidgetSearch } from '@/components/survey/impactCo2'
import { describe, expect, it } from '@jest/globals'

describe('Impact CO2 widget search', () => {
  it('shows the prototype daily transport modes in list mode', () => {
    const search = getImpactCo2WidgetSearch('DT')
    const searchParams = new URLSearchParams(search)
    const modes = searchParams.get('modes')?.split(',')

    expect(searchParams.get('defaultMode')).toBe('list')
    expect(searchParams.get('km')).toBe('10')
    expect(modes).toEqual([
      'intercites',
      'voiturethermique+1',
      'voiturethermique',
      'voitureelectrique+1',
      'voitureelectrique',
      'autocar',
      'marche',
      'velo',
      'veloelectrique',
      'busthermique',
      'tramway',
      'metro',
      'scooter',
      'moto',
      'rer',
      'buselectrique',
      'trottinette',
      'busgnv',
    ])
    expect(searchParams.get('comparison')).toBe('voiturethermique,autocar')
  })

  it('shows the prototype professional transport modes in list mode without van', () => {
    const search = getImpactCo2WidgetSearch('transport')
    const searchParams = new URLSearchParams(search)
    const modes = searchParams.get('modes')?.split(',')

    expect(searchParams.get('defaultMode')).toBe('list')
    expect(searchParams.get('km')).toBe('100')
    expect(modes).toEqual([
      'tgv',
      'voiturethermique+1',
      'voiturethermique',
      'voitureelectrique+1',
      'voitureelectrique',
      'autocar',
      'moto',
      'ter',
      'avion',
      'intercites',
    ])
    expect(searchParams.has('comparison')).toBe(false)
    expect(search).toContain('voitureelectrique%2B1')
    expect(search).toContain('voiturethermique%2B1')
  })
})
