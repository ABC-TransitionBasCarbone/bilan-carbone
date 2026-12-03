import { dbActualizedAuth } from '@/services/auth'
import {
  deleteManagedMessageBanner,
  getActiveMessageBanners,
  getManagedMessageBanners,
  saveManagedMessageBanner,
} from '@abc-transitionbascarbone/common/db/db'
import { Environment, RoleMip } from '@abc-transitionbascarbone/common/db/enums'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import {
  deleteMessageBannerForManagement,
  getCurrentMessageBanners,
  getMessageBannersForManagement,
  saveMessageBannerForManagement,
} from '@abc-transitionbascarbone/common/services/serverFunctions/messageBanner'
import { messageBannerEnvironments } from '@abc-transitionbascarbone/common/utils/messageBanner.command'
import { expect, it } from '@jest/globals'

jest.mock('@abc-transitionbascarbone/common/db/db', () => ({
  deleteManagedMessageBanner: jest.fn(),
  getActiveMessageBanners: jest.fn(),
  getManagedMessageBanners: jest.fn(),
  saveManagedMessageBanner: jest.fn(),
}))
jest.mock('@/services/auth', () => ({ dbActualizedAuth: jest.fn(), auth: jest.fn() }))

const command = {
  message: ' Maintenance ',
  environments: [Environment.MIP, Environment.BC],
  startDate: new Date('2026-11-17T10:00:00Z'),
  endDate: new Date('2026-11-18T10:00:00Z'),
}
const id = '97fcde8c-3702-4c5d-bd29-73277c339676'

beforeEach(() => {
  jest.resetAllMocks()
  jest.spyOn(console, 'error').mockImplementation()
  jest.spyOn(console, 'log').mockImplementation()
})
afterEach(() => jest.restoreAllMocks())

it.each([null, { user: { id: 'user', role: RoleMip.ADMIN } }])('blocks unauthorized management %j', async (session) => {
  jest.mocked(dbActualizedAuth).mockResolvedValue(session as Awaited<ReturnType<typeof dbActualizedAuth>>)
  for (const result of [
    await getMessageBannersForManagement(),
    await saveMessageBannerForManagement(command),
    await deleteMessageBannerForManagement(id),
  ]) {
    expect(result).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
  }
  expect(getManagedMessageBanners).not.toHaveBeenCalled()
  expect(saveManagedMessageBanner).not.toHaveBeenCalled()
  expect(deleteManagedMessageBanner).not.toHaveBeenCalled()
})

it('allows super admins to manage MIP banners', async () => {
  jest.mocked(dbActualizedAuth).mockResolvedValue({
    user: { id: 'super-admin', role: RoleMip.SUPER_ADMIN },
  } as Awaited<ReturnType<typeof dbActualizedAuth>>)
  jest.mocked(getManagedMessageBanners).mockResolvedValue([])

  expect(await getMessageBannersForManagement()).toEqual({ success: true, data: [] })
  expect((await saveMessageBannerForManagement(command)).success).toBe(true)
  expect(saveManagedMessageBanner).toHaveBeenCalledWith(messageBannerEnvironments, {
    ...command,
    message: 'Maintenance',
  })
  expect((await deleteMessageBannerForManagement(id)).success).toBe(true)
  expect(deleteManagedMessageBanner).toHaveBeenCalledWith(messageBannerEnvironments, id)
})

it('fetches MIP banners for the authenticated session', async () => {
  expect(await getCurrentMessageBanners()).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
  expect(getActiveMessageBanners).not.toHaveBeenCalled()

  jest.mocked(dbActualizedAuth).mockResolvedValue({
    user: { id: 'user', role: RoleMip.ADMIN, environment: Environment.MIP },
  } as Awaited<ReturnType<typeof dbActualizedAuth>>)
  jest.mocked(getActiveMessageBanners).mockResolvedValue([])

  expect(await getCurrentMessageBanners()).toEqual({ success: true, data: [] })
  expect(getActiveMessageBanners).toHaveBeenCalledWith(Environment.MIP)
})
