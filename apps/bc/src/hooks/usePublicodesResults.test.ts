import type { FullStudy } from '@/db/study'
import { aggregateBaseResultsByPost, computeBaseResultsByPostFromEngine } from '@/services/results/publicodes'
import { loadSituations } from '@/services/serverFunctions/situation'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { act, renderHook, waitFor } from '@testing-library/react'
import { usePublicodesResults } from './usePublicodesResults'

jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }))
jest.mock('@/services/serverFunctions/situation', () => ({ loadSituations: jest.fn() }))
jest.mock('@/services/results/publicodes', () => ({
  computeBaseResultsByPostFromEngine: jest.fn(),
  aggregateBaseResultsByPost: jest.fn(),
}))
jest.mock('@/services/publicodes/simplifiedPublicodesConfig', () => ({
  getSimplifiedPublicodesConfig: () => ({
    posts: [],
    subPostsByPost: {},
    getEngine: () => ({ shallowCopy: () => ({ setSituation: jest.fn() }) }),
  }),
}))

const mockLoad = loadSituations as jest.Mock
const mockCompute = computeBaseResultsByPostFromEngine as jest.Mock
const mockAggregate = aggregateBaseResultsByPost as jest.Mock
const study = { id: 'study-1', sites: [{ id: 'site-1' }], subPostsConfigVersion: null } as FullStudy
const results = [{ post: 'total', label: 'Total', value: 42, children: [] }]

describe('usePublicodesResults', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockCompute.mockReturnValue(results)
    mockAggregate.mockImplementation((sites) => sites[0] ?? [])
  })

  it.each([Environment.CLICKSON, Environment.CUT])(
    'calculates supplied %s PDF situations immediately without a server action',
    (environment) => {
      const { result, rerender } = renderHook(
        ({ value }) =>
          usePublicodesResults(study, 'all', environment, [{ studySiteId: 'site-1', situation: { value } }]),
        { initialProps: { value: 1 } },
      )
      expect(result.current.isLoading).toBe(false)
      expect(result.current.bySite['site-1']).toEqual(results)
      rerender({ value: 2 })
      expect(mockCompute).toHaveBeenCalledTimes(2)
      expect(mockLoad).not.toHaveBeenCalled()
    },
  )

  it('waits for situations before exposing computed results', async () => {
    let resolveLoad: (value: object) => void = () => {}
    mockLoad.mockReturnValue(new Promise((resolve) => (resolveLoad = resolve)))
    const { result } = renderHook(() => usePublicodesResults(study, 'all', Environment.CLICKSON))
    expect(result.current.isLoading).toBe(true)
    expect(result.current.aggregated).toEqual([])
    await act(async () => resolveLoad({ success: true, data: [{ studySiteId: 'site-1', situation: { value: 1 } }] }))
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.aggregated).toEqual(results)
  })

  it('reports loading failures', async () => {
    mockLoad.mockResolvedValue({ success: false, errorMessage: 'load failed' })
    const { result } = renderHook(() => usePublicodesResults(study, 'all', Environment.CLICKSON))
    await waitFor(() => expect(result.current.error).toBe('load failed'))
    expect(result.current.isLoading).toBe(false)
  })
})
