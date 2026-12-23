/** @jest-environment node */

import { Environment, UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import { sendEmail } from '@abc-transitionbascarbone/common/services/email/send'
import ejs from 'ejs'
import path from 'path'
import { sendCourseProfessorEmail, sendCourseProfessorFailureReport } from './courseProfessorEmails'

jest.mock('next-intl/server', () => ({ getTranslations: jest.fn() }))
jest.mock('@abc-transitionbascarbone/common/utils/environment', () => ({
  getEnvVar: jest.fn(async () => 'support@example.test'),
}))
jest.mock('@abc-transitionbascarbone/common/services/email/send', () => ({
  ...jest.requireActual('@abc-transitionbascarbone/common/services/email/send'),
  sendEmail: jest.fn(),
}))

const session = {
  name: 'Formation BC',
  environment: Environment.COURSE_BC,
  startDate: new Date('2026-11-01'),
  endDate: new Date('2026-11-08'),
  code: '123456',
  status: UserStatus.ACTIVE,
}
const originalBaseUrl = process.env.NEXTAUTH_URL

const renderProfessorEmail = () =>
  ejs.renderFile(
    path.resolve(
      process.cwd(),
      '..',
      '..',
      'packages',
      'common',
      'services',
      'email',
      'views',
      'common',
      'course-professor.ejs',
    ),
    { ...jest.mocked(sendEmail).mock.lastCall![4], t_goodDay: '', t_regards: '', t_team: '' },
  )

beforeEach(() => {
  process.env.NEXTAUTH_URL = 'https://example.test'
  jest
    .mocked(sendEmail)
    .mockReset()
    .mockResolvedValue({ rejected: [], envelope: { from: '', to: [] }, messageId: '' })
})

afterAll(() => {
  if (originalBaseUrl === undefined) {
    delete process.env.NEXTAUTH_URL
  } else {
    process.env.NEXTAUTH_URL = originalBaseUrl
  }
})

it('explains activation once and lists codes for each session in the inactive environment', async () => {
  await sendCourseProfessorEmail('professor@example.test', [
    session,
    {
      ...session,
      name: 'Formation TILT',
      environment: Environment.COURSE_TILT,
      code: '234567',
      status: UserStatus.IMPORTED,
    },
    {
      ...session,
      name: 'Autre formation TILT',
      environment: Environment.COURSE_TILT,
      code: '345678',
      status: UserStatus.IMPORTED,
    },
  ])
  expect(sendEmail).toHaveBeenCalledTimes(1)
  expect(sendEmail).toHaveBeenCalledWith(
    Environment.COURSE_BC,
    ['professor@example.test'],
    expect.any(String),
    'course-professor',
    expect.any(Object),
  )
  const html = await renderProfessorEmail()
  expect(html).toContain('Formation BC')
  expect(html).toContain('https://example.test/course-bc/login')
  expect(html).toContain('Formation TILT')
  expect(html).toContain('https://example.test/course-tilt/login')
  expect(html).toContain('234567')
  expect(html).toContain('345678')
  expect(html).not.toContain('123456')
  expect(html.match(/Pour activer votre compte/g)).toHaveLength(1)
  expect(html).toContain("Un seul code parmi ceux des sessions d'un même espace suffit")
  expect(html).toContain("utilisez un code correspondant à chacun d'eux")
  expect(html).toContain('compte activé')
  expect(html).toContain('compte à activer')
})

it('gives suspended accounts support instructions rather than activation codes', async () => {
  await sendCourseProfessorEmail('professor@example.test', [{ ...session, status: UserStatus.SUSPENDED }])
  const html = await renderProfessorEmail()
  expect(html).toContain('compte est suspendu')
  expect(html).not.toContain('Pour activer votre compte')
  expect(html).not.toContain('123456')
})

it('does not request activation when the account is already active', async () => {
  await sendCourseProfessorEmail('professor@example.test', [session])
  const html = await renderProfessorEmail()
  expect(html).toContain('compte activé')
  expect(html).not.toContain('Pour activer votre compte')
  expect(html).not.toContain('123456')
})

it('surfaces rejected deliveries and sends failures to support', async () => {
  jest.mocked(sendEmail).mockResolvedValueOnce({
    rejected: ['professor@example.test'],
    envelope: { from: '', to: [] },
    messageId: '',
  })
  await expect(sendCourseProfessorEmail('professor@example.test', [session])).rejects.toThrow('Email rejected')
  await sendCourseProfessorFailureReport([{ email: 'professor@example.test', sessions: [session] }])
  expect(sendEmail).toHaveBeenLastCalledWith(
    Environment.BC,
    ['support@example.test'],
    expect.any(String),
    'course-professor-failures',
    { failures: [{ email: 'professor@example.test', sessions: [session] }] },
  )
})
