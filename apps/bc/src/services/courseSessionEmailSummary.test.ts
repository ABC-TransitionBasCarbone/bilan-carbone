/** @jest-environment node */

import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { sendCourseSessionsCreatedEmail } from '@abc-transitionbascarbone/common/services/email/email'
import { sendEmail } from '@abc-transitionbascarbone/common/services/email/send'
import ejs from 'ejs'
import path from 'path'

jest.mock('next-intl/server', () => ({ getTranslations: jest.fn() }))
jest.mock('@abc-transitionbascarbone/common/utils/environment', () => ({
  getEnvVar: jest.fn(async () => 'support@example.test'),
}))
jest.mock('@abc-transitionbascarbone/common/services/email/send', () => ({
  ...jest.requireActual('@abc-transitionbascarbone/common/services/email/send'),
  sendEmail: jest.fn(),
}))

const results = [
  {
    sessionName: 'Formation',
    environment: Environment.COURSE_BC,
    trainee: { firstName: 'Camille', lastName: 'Martin', email: 'trainee@example.test' },
    sent: false,
  },
]

const trainee = { firstName: 'Camille', lastName: 'Martin', email: 'trainee@example.test' }
const session = {
  name: 'Formation',
  environment: Environment.COURSE_BC,
  startDate: new Date('2026-11-01'),
  endDate: new Date('2026-11-08'),
  code: '123456',
  trainees: [trainee],
  professor: null,
}
const updatedSession = {
  name: 'Formation',
  environment: Environment.COURSE_TILT,
  startDate: session.startDate,
  courseOrganismId: 'organism',
  dates: [],
  professor: null,
  addedTrainees: [trainee],
  removedTrainees: [],
}

const renderSummary = async (data: Record<string, unknown>) =>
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
      'course-sessions-created.ejs',
    ),
    { ...data, t_goodDay: '', t_regards: '', t_team: '' },
  )

it('shows a warning first and attaches successes to the right trainee and environment', async () => {
  jest.mocked(sendEmail).mockResolvedValue({ rejected: [] })
  await sendCourseSessionsCreatedEmail(
    'of@example.test',
    'OF',
    [session],
    [updatedSession],
    [
      { ...results[0], sent: true },
      { ...results[0], environment: Environment.COURSE_TILT, sent: false },
    ],
  )
  expect(sendEmail).toHaveBeenCalledWith(
    Environment.BC,
    ['of@example.test', 'support@example.test'],
    expect.any(String),
    'course-sessions-created',
    expect.any(Object),
  )

  const html = await renderSummary(jest.mocked(sendEmail).mock.lastCall![4])
  expect(html.indexOf('Attention :')).toBeLessThan(html.indexOf('Bonjour,'))
  expect(html).toContain('échec de l’envoi')
  expect(html.match(/trainee@example\.test — e-mail envoyé/g)).toHaveLength(1)
  expect(html).not.toContain('Envoi des e-mails aux stagiaires</h2>')
})

it('shows successes beside added trainees without a warning', async () => {
  jest.mocked(sendEmail).mockResolvedValue({ rejected: [] })
  await sendCourseSessionsCreatedEmail(
    'of@example.test',
    'OF',
    [session],
    [updatedSession],
    [
      { ...results[0], sent: true },
      { ...results[0], environment: Environment.COURSE_TILT, sent: true },
    ],
  )
  const html = await renderSummary(jest.mocked(sendEmail).mock.lastCall![4])
  expect(html).not.toContain('Attention :')
  expect(html.match(/trainee@example\.test — e-mail envoyé/g)).toHaveLength(2)
})

it('warns when the delivery status is unknown', async () => {
  jest.mocked(sendEmail).mockResolvedValue({ rejected: [] })
  await sendCourseSessionsCreatedEmail('of@example.test', 'OF', [session], [], [{ ...results[0], sent: null }])
  const html = await renderSummary(jest.mocked(sendEmail).mock.lastCall![4])
  expect(html).toContain('état inconnu')
  expect(html.indexOf('Attention :')).toBeLessThan(html.indexOf('Bonjour,'))
})

it('reports partial recipient rejection as a failure', async () => {
  jest.mocked(sendEmail).mockResolvedValue({ rejected: ['of@example.test'] })
  await expect(sendCourseSessionsCreatedEmail('of@example.test', 'OF', [], [], results)).rejects.toThrow(
    'Email rejected for one or more recipients',
  )
})
