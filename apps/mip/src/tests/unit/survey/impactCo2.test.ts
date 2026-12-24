import { getImpactCo2WidgetSearch } from '@/components/survey/impactCo2'
import { describe, expect, it } from '@jest/globals'

describe('Impact CO2 widget search', () => {
  it('uses the prototype professional transport modes without van', () => {
    const search = getImpactCo2WidgetSearch('transport')
    const searchParams = new URLSearchParams(search)
    const modes = searchParams.get('modes')?.split(',')
    const comparison = searchParams.get('comparison')?.split(',')

    expect(modes).toEqual([
      'tgv',
      'intercites',
      'ter',
      'voitureelectrique+1',
      'autocar',
      'voitureelectrique',
      'voiturethermique+1',
      'moto',
      'voiturethermique',
      'avioncourtcourrier',
      'avionlongcourrier',
    ])
    expect(comparison).toEqual(['avioncourtcourrier', 'intercites'])
  })
})
