import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { cookies } from 'next/headers'
import { switchEnvironment } from './environment'

jest.mock('next/headers', () => ({ cookies: jest.fn() }))

describe('switchEnvironment', () => {
  const get = jest.fn()
  const set = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(cookies).mockResolvedValue({
      get,
      set,
      getAll: jest.fn(),
      has: jest.fn(),
      delete: jest.fn(),
      size: 0,
      [Symbol.iterator]: jest.fn(),
    })
  })

  it('does not rewrite the current environment', async () => {
    get.mockReturnValue({ value: Environment.BC })

    await switchEnvironment(Environment.BC)

    expect(set).not.toHaveBeenCalled()
  })

  it.each([undefined, { value: Environment.CUT }])('sets the environment when it differs', async (current) => {
    get.mockReturnValue(current)

    await switchEnvironment(Environment.BC)

    expect(set).toHaveBeenCalledWith('ENVIRONMENT', Environment.BC)
  })
})
