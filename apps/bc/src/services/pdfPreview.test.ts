import { getAccountById } from '@/db/account'
import { getSituationsByStudySites } from '@/db/situation'
import { getStudyById } from '@/db/study'
import { NOT_FOUND } from '@/services/permissions/check'
import { hasReadAccessOnStudy } from '@/services/permissions/study'
import { UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import jwt from 'jsonwebtoken'
import { getPdfPreviewData } from './pdfPreview'

jest.mock('server-only', () => ({}))
jest.mock('@/services/auth', () => ({ auth: jest.fn().mockResolvedValue(null) }))
jest.mock('@/db/account', () => ({ getAccountById: jest.fn() }))
jest.mock('@/db/situation', () => ({ getSituationsByStudySites: jest.fn() }))
jest.mock('@/db/study', () => ({ getStudyById: jest.fn() }))
jest.mock('@/services/permissions/study', () => ({ hasReadAccessOnStudy: jest.fn() }))

const mockAccount = getAccountById as jest.Mock
const mockSituations = getSituationsByStudySites as jest.Mock
const mockStudy = getStudyById as jest.Mock
const mockPermission = hasReadAccessOnStudy as jest.Mock
const secret = 'test-secret'
const payload = {
  userId: 'user-1',
  accountId: 'account-1',
  organizationVersionId: 'org-1',
  studyId: 'study-1',
  locale: 'fr',
}
const sign = (value: Record<string, string | null> = payload, expiresIn = 60) => jwt.sign(value, secret, { expiresIn })

describe('getPdfPreviewData', () => {
  const previousSecret = process.env.PDF_JWT_SECRET

  beforeEach(() => {
    jest.clearAllMocks()
    process.env.PDF_JWT_SECRET = secret
    mockAccount.mockResolvedValue({
      id: 'account-1',
      userId: 'user-1',
      organizationVersionId: 'org-1',
      status: UserStatus.ACTIVE,
      environment: 'CLICKSON',
      user: { id: 'user-1' },
    })
    mockPermission.mockResolvedValue(true)
    mockStudy.mockResolvedValue({ sites: [{ id: 'site-1' }] })
    mockSituations.mockResolvedValue([{ studySiteId: 'site-1', situation: {} }])
  })

  afterAll(() => {
    if (previousSecret === undefined) {
      delete process.env.PDF_JWT_SECRET
    } else {
      process.env.PDF_JWT_SECRET = previousSecret
    }
  })

  it('loads only the sites of an authorized study', async () => {
    const result = await getPdfPreviewData(sign(), 'study-1')
    expect(result.success && result.data.situations).toEqual([{ studySiteId: 'site-1', situation: {} }])
    expect(mockSituations).toHaveBeenCalledWith(['site-1'])
  })

  it('accepts an authorized account without an organization', async () => {
    mockAccount.mockResolvedValueOnce({
      id: 'account-1',
      userId: 'user-1',
      organizationVersionId: null,
      status: UserStatus.ACTIVE,
      environment: 'CLICKSON',
      user: { id: 'user-1' },
    })
    expect((await getPdfPreviewData(sign({ ...payload, organizationVersionId: null }), 'study-1')).success).toBe(true)
  })

  it.each([
    ['invalid token', 'invalid', 'study-1'],
    ['expired token', sign(payload, -1), 'study-1'],
    ['another study', sign(), 'study-2'],
  ])('rejects %s', async (_label, token, studyId) => {
    expect(await getPdfPreviewData(token, studyId)).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    expect(mockSituations).not.toHaveBeenCalled()
  })

  it('rejects an inactive account and revoked study access', async () => {
    mockAccount.mockResolvedValueOnce({ status: UserStatus.SUSPENDED })
    expect(await getPdfPreviewData(sign(), 'study-1')).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    mockPermission.mockResolvedValueOnce(false)
    expect(await getPdfPreviewData(sign(), 'study-1')).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    expect(mockSituations).not.toHaveBeenCalled()
  })

  it('rejects an account belonging to a different user', async () => {
    mockAccount.mockResolvedValueOnce({
      id: 'account-1',
      userId: 'other-user',
      organizationVersionId: 'org-1',
      status: UserStatus.ACTIVE,
    })
    expect(await getPdfPreviewData(sign(), 'study-1')).toEqual({ success: false, errorMessage: NOT_AUTHORIZED })
    expect(mockSituations).not.toHaveBeenCalled()
  })

  it('reports a missing study', async () => {
    mockStudy.mockResolvedValueOnce(null)
    expect(await getPdfPreviewData(sign(), 'study-1')).toEqual({ success: false, errorMessage: NOT_FOUND })
  })

  it('reports unexpected failures', async () => {
    mockStudy.mockRejectedValueOnce(new Error('database unavailable'))
    expect(await getPdfPreviewData(sign(), 'study-1')).toEqual({ success: false, errorMessage: 'database unavailable' })
  })
})
