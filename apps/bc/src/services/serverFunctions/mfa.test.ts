import { getMfaReminder, updateMfaReminder } from '@/db/mfa'
import { auth } from '@/services/auth'
import { getMockedDbActualizedAuth } from '@/tests/utils/models/user'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { delayMfaPrompt, dismissMfaPrompt, shouldDisplayMfaPrompt } from './mfa'

jest.mock('@/db/mfa', () => ({
  getMfaReminder: jest.fn(),
  updateMfaReminder: jest.fn(),
}))
jest.mock('@/services/auth', () => ({ auth: jest.fn() }))
jest.mock('@/utils/serverResponse', () => ({
  withServerResponse: async (_name: string, fn: () => Promise<unknown>) => {
    try {
      return { success: true, data: await fn() }
    } catch (error) {
      return { success: false, errorMessage: error instanceof Error ? error.message : 'Unknown error' }
    }
  },
}))

const mockAuth = jest.mocked(auth)
const mockGetMfaReminder = jest.mocked(getMfaReminder)
const mockUpdateMfaReminder = jest.mocked(updateMfaReminder)

describe('MFA reminder', () => {
  const now = new Date('2026-01-01T12:00:00Z')

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now)
    jest.clearAllMocks()
    process.env.MFA_ENABLED = 'true'
    mockAuth.mockResolvedValue(getMockedDbActualizedAuth(undefined, { id: 'user-id' }))
  })

  afterEach(() => {
    delete process.env.MFA_ENABLED
    jest.useRealTimers()
  })

  it.each([
    [null, false],
    [new Date('2026-01-01T11:59:59Z'), true],
    [new Date('2026-01-01T12:00:00Z'), true],
    [new Date('2026-01-01T12:00:01Z'), false],
  ])('shows the prompt based on the saved reminder date', async (mfaReminderAt, expected) => {
    mockGetMfaReminder.mockResolvedValue({ mfaReminderAt })
    await expect(shouldDisplayMfaPrompt()).resolves.toEqual({ success: true, data: expected })
    expect(mockGetMfaReminder).toHaveBeenCalledWith('user-id')
  })

  it('saves a reminder exactly one week later for the authenticated user', async () => {
    await expect(delayMfaPrompt()).resolves.toEqual({ success: true, data: undefined })
    expect(mockUpdateMfaReminder).toHaveBeenCalledWith('user-id', new Date('2026-01-08T12:00:00Z'))
  })

  it('does not show the prompt again after dismissal', async () => {
    await expect(dismissMfaPrompt()).resolves.toEqual({ success: true, data: undefined })
    expect(mockUpdateMfaReminder).toHaveBeenCalledWith('user-id', null)
  })

  it('rejects reminders when MFA is disabled or the user is not authenticated', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined)
    process.env.MFA_ENABLED = 'false'
    await expect(delayMfaPrompt()).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    process.env.MFA_ENABLED = 'true'
    mockAuth.mockResolvedValue(null)
    await expect(delayMfaPrompt()).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    mockAuth.mockResolvedValue(getMockedDbActualizedAuth(undefined, { needsAccountSelection: true }))
    await expect(delayMfaPrompt()).resolves.toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    expect(mockUpdateMfaReminder).not.toHaveBeenCalled()
    jest.restoreAllMocks()
  })

  it('reports a storage failure instead of dismissing the prompt', async () => {
    mockUpdateMfaReminder.mockRejectedValueOnce(new Error('Database unavailable'))
    await expect(delayMfaPrompt()).resolves.toEqual({ success: false, errorMessage: 'Database unavailable' })
  })
})
