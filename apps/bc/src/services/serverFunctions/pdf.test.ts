import { dbActualizedAuth } from '@/services/auth'
import { hasReadAccessOnStudy } from '@/services/permissions/study'
import axios from 'axios'
import jwt from 'jsonwebtoken'
import { getLocale } from 'next-intl/server'
import { generateStudySummaryPDF } from './pdf'

jest.mock('@/services/auth', () => ({ auth: jest.fn(), dbActualizedAuth: jest.fn() }))
jest.mock('@/services/permissions/study', () => ({ hasReadAccessOnStudy: jest.fn() }))
jest.mock('next-intl/server', () => ({ getLocale: jest.fn() }))
jest.mock('axios', () => ({ __esModule: true, default: { post: jest.fn() }, isAxiosError: jest.fn() }))

const mockAuth = dbActualizedAuth as jest.Mock
const mockPermission = hasReadAccessOnStudy as jest.Mock
const mockPost = axios.post as jest.Mock
const mockLocale = getLocale as jest.Mock
const originalEnv = process.env

describe('generateStudySummaryPDF', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env = {
      ...originalEnv,
      PDF_SERVICE_URL: 'http://localhost:3001',
      PDF_SERVICE_API_SECRET: 'test-api-secret',
      PDF_JWT_SECRET: 'test-jwt-secret',
      NEXTAUTH_URL: 'http://localhost:3000',
    }
    mockAuth.mockResolvedValue({
      user: { id: 'user-1', accountId: 'account-1', organizationVersionId: 'org-1', environment: 'CLICKSON' },
    })
    mockPermission.mockResolvedValue(true)
    mockLocale.mockResolvedValue('fr')
    mockPost.mockResolvedValue({ data: Buffer.from('%PDF') })
  })

  afterAll(() => {
    process.env = originalEnv
  })

  it('refuses to generate a PDF without read access', async () => {
    mockPermission.mockResolvedValue(false)
    expect((await generateStudySummaryPDF('study-1', 'Study', 2026)).success).toBe(false)
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('signs the requesting account into the preview token', async () => {
    const result = await generateStudySummaryPDF('study-1', 'Study', 2026)
    expect(result.success).toBe(true)
    const url = new URL(mockPost.mock.calls[0][1].url)
    const token = url.searchParams.get('t')
    expect(token).not.toBeNull()
    expect(jwt.verify(token!, 'test-jwt-secret')).toMatchObject({
      accountId: 'account-1',
      userId: 'user-1',
      organizationVersionId: 'org-1',
      studyId: 'study-1',
    })
  })
})
