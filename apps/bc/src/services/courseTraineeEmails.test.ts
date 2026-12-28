/** @jest-environment node */

import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { Environment, UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import { sendCourseSessionsCreatedEmail } from '@abc-transitionbascarbone/common/services/email/email'
import { sendEmail } from '@abc-transitionbascarbone/common/services/email/send'
import ejs from 'ejs'
import path from 'path'
import {
  sendCourseTraineeEmails,
  sendCourseTraineeReport,
  sendCourseTraineeWelcome,
  sendManualCourseTraineeWelcome,
} from './courseTraineeEmails'

jest.mock('@abc-transitionbascarbone/common/db/enums', () => ({
  CourseSessionTraineeOrganizationStatus: { ACTIVE: 'ACTIVE', INACTIVE: 'INACTIVE' },
  Environment: { BC: 'BC', COURSE_BC: 'COURSE_BC', COURSE_TILT: 'COURSE_TILT' },
  UserStatus: { IMPORTED: 'IMPORTED', ACTIVE: 'ACTIVE', SUSPENDED: 'SUSPENDED' },
}))
jest.mock('@abc-transitionbascarbone/common/db/client', () => ({
  prismaClient: {
    account: { findFirstOrThrow: jest.fn() },
    courseSession: { findMany: jest.fn(), findUniqueOrThrow: jest.fn() },
  },
}))
jest.mock('@abc-transitionbascarbone/common/services/email/email', () => ({
  sendCourseSessionsCreatedEmail: jest.fn(),
}))
jest.mock('@abc-transitionbascarbone/common/services/email/send', () => ({
  sendEmail: jest.fn(),
  assertEmailAccepted: jest.fn((result) => {
    if (result?.rejected?.length) {
      throw new Error('Email rejected for one or more recipients')
    }
  }),
}))
jest.mock('@abc-transitionbascarbone/common/utils/environment', () => ({
  getEnvVar: jest.fn(async () => 'support@example.test'),
}))

const client = jest.mocked(prismaClient)
const send = jest.mocked(sendEmail)
const originalEnv = process.env
const today = new Date('2026-11-01T00:00:00Z')
const trainee = { firstName: 'Camille', lastName: 'Martin', email: 'trainee@example.test' }
const session = {
  id: 'session',
  name: 'Formation',
  type: 'INITIAL',
  environment: Environment.COURSE_BC,
  code: '123456',
  startDate: new Date('2026-11-03T00:00:00Z'),
  endDate: new Date('2026-11-08T00:00:00Z'),
  courseOrganismId: 'organism',
  courseOrganism: { id: 'organism', name: 'OF', contactEmail: 'of@example.test' },
}
const account = {
  status: UserStatus.IMPORTED,
  createdStudies: [],
  organizationVersion: { traineeCourseSessions: [{ courseStatus: 'INACTIVE' }] },
}

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(today)
  jest.clearAllMocks()
  process.env = { ...originalEnv, COURSE_TRAINEE_REMINDER_DAYS: '7', NEXTAUTH_URL: 'https://example.test' }
  client.account.findFirstOrThrow.mockResolvedValue(account as never)
  client.courseSession.findMany.mockResolvedValue([] as never)
  client.courseSession.findUniqueOrThrow.mockResolvedValue(session as never)
  send.mockResolvedValue({} as never)
})

afterEach(() => {
  jest.useRealTimers()
  process.env = originalEnv
})

it('queries only the configured reminder day', async () => {
  process.env.COURSE_TRAINEE_REMINDER_DAYS = '8'
  await sendCourseTraineeEmails()
  expect(client.courseSession.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        endDate: { gte: new Date('2026-11-09'), lt: new Date('2026-11-10') },
      }),
    }),
  )
})

it.each([Environment.COURSE_BC, Environment.COURSE_TILT])(
  'sends the welcome on registration and indicates a nearby session in %s',
  async (environment) => {
    const result = await sendCourseTraineeWelcome({ ...session, environment } as never, trainee)
    expect(result.sent).toBe(true)
    expect(send).toHaveBeenCalledWith(
      environment,
      [trainee.email],
      expect.any(String),
      'course-trainee',
      expect.objectContaining({ welcome: true, near: true, active: false, code: '123456', canCreateStudy: false }),
    )
  },
)

it('reports a failed welcome without retrying the trainee', async () => {
  send.mockRejectedValueOnce(new Error('SMTP failed'))
  const log = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  expect(await sendCourseTraineeWelcome(session as never, trainee)).toEqual({
    sessionName: session.name,
    environment: session.environment,
    trainee,
    emailType: 'Premier e-mail',
    sent: false,
  })
  expect(send).toHaveBeenCalledTimes(1)
  log.mockRestore()
})

it('sends one reminder report per organization, including successes and failures', async () => {
  const second = { firstName: 'Alex', lastName: 'Dupont', email: 'second@example.test' }
  const prepared = { firstName: 'Sam', lastName: 'Martin', email: 'prepared@example.test' }
  client.courseSession.findMany.mockResolvedValue([
    {
      ...session,
      traineeOrganizations: [
        {
          organizationVersion: {
            userAccounts: [trainee, second, prepared].map((user) => ({
              environment: Environment.COURSE_BC,
              user,
            })),
          },
        },
      ],
    },
  ] as never)
  client.account.findFirstOrThrow
    .mockResolvedValueOnce(account as never)
    .mockResolvedValueOnce(account as never)
    .mockResolvedValueOnce({
      ...account,
      status: UserStatus.ACTIVE,
      createdStudies: [{ emissionSources: [{ id: 'source' }] }],
    } as never)
  send
    .mockResolvedValueOnce({} as never)
    .mockRejectedValueOnce(new Error('SMTP failed'))
    .mockResolvedValueOnce({} as never)
  const log = jest.spyOn(console, 'error').mockImplementation(() => undefined)

  await expect(sendCourseTraineeEmails()).rejects.toThrow('Course trainee reminders failed')
  expect(client.courseSession.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ endDate: { gte: new Date('2026-11-08'), lt: new Date('2026-11-09') } }),
      select: expect.objectContaining({
        traineeOrganizations: expect.objectContaining({ where: { createdAt: { lt: today } } }),
      }),
    }),
  )
  expect(send).toHaveBeenCalledTimes(3)
  expect(send).toHaveBeenLastCalledWith(
    Environment.BC,
    ['support@example.test', 'of@example.test'],
    expect.any(String),
    'course-trainee-report',
    {
      results: [
        {
          sessionName: session.name,
          environment: session.environment,
          trainee,
          emailType: 'Rappel : activation du compte',
          sent: true,
        },
        {
          sessionName: session.name,
          environment: session.environment,
          trainee: second,
          emailType: 'Rappel : activation du compte',
          sent: false,
        },
      ],
      professorEmailResults: [],
    },
  )
  log.mockRestore()
})

it('notifies support when reminder preparation fails', async () => {
  client.courseSession.findMany.mockRejectedValue(new Error('DB unavailable'))
  const log = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  await expect(sendCourseTraineeEmails()).rejects.toThrow('DB unavailable')
  expect(send).toHaveBeenCalledWith(
    Environment.BC,
    ['support@example.test'],
    expect.any(String),
    'course-trainee-report',
    { results: [], professorEmailResults: [] },
  )
  log.mockRestore()
})

it.each([false, null])('includes professor delivery status in the support fallback report (%s)', async (sent) => {
  const professor = { firstName: 'Alex', lastName: 'Dupont', email: 'professor@example.test' }
  await sendCourseTraineeReport(
    null,
    'Échec',
    [],
    [{ sessionName: session.name, environment: session.environment, professor, sent }],
  )
  const html = await ejs.renderFile(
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
      'course-trainee-report.ejs',
    ),
    { ...send.mock.lastCall![4], t_goodDay: '', t_regards: '', t_team: '' },
  )
  expect(html).toContain('professor@example.test')
  expect(html).toContain(sent === null ? 'état inconnu' : 'échec de l’envoi')
  expect(html).not.toContain("Une erreur s'est produite")
})

it('alerts support when the OF rejects the reminder report', async () => {
  client.courseSession.findMany.mockResolvedValue([
    {
      ...session,
      traineeOrganizations: [
        { organizationVersion: { userAccounts: [{ environment: Environment.COURSE_BC, user: trainee }] } },
      ],
    },
  ] as never)
  send.mockResolvedValueOnce({} as never).mockResolvedValueOnce({ rejected: ['of@example.test'] } as never)
  const log = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  await expect(sendCourseTraineeEmails()).rejects.toThrow('Course trainee reminders failed')
  expect(send).toHaveBeenLastCalledWith(
    Environment.BC,
    ['support@example.test'],
    'Échec du récapitulatif des rappels de formation',
    'course-trainee-report',
    {
      results: [
        {
          sessionName: session.name,
          environment: session.environment,
          trainee,
          emailType: 'Rappel : activation du compte',
          sent: true,
        },
      ],
      professorEmailResults: [],
    },
  )
  log.mockRestore()
})

it('renders an active trainee reminder for missing emission sources without activation instructions', async () => {
  client.courseSession.findMany.mockResolvedValue([
    {
      ...session,
      traineeOrganizations: [
        { organizationVersion: { userAccounts: [{ environment: Environment.COURSE_BC, user: trainee }] } },
      ],
    },
  ] as never)
  client.account.findFirstOrThrow.mockResolvedValue({
    ...account,
    status: UserStatus.ACTIVE,
    createdStudies: [{ emissionSources: [] }],
    organizationVersion: { traineeCourseSessions: [{ courseStatus: 'ACTIVE' }] },
  } as never)
  await sendCourseTraineeEmails()
  const html = await ejs.renderFile(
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
      'course-trainee.ejs',
    ),
    { ...send.mock.calls[0][4], t_goodDay: '', t_regards: '', t_team: '' },
  )
  expect(html).toContain("ajouter des sources d'émissions")
  expect(html).not.toContain('activer votre compte')
  expect(html).not.toContain('123456')
})

it('includes manual registrations in the existing OF summary', async () => {
  await sendManualCourseTraineeWelcome(session.id, trainee)
  expect(sendCourseSessionsCreatedEmail).toHaveBeenCalledWith(
    'of@example.test',
    'OF',
    [],
    [expect.objectContaining({ name: session.name, addedTrainees: [trainee] })],
    [{ sessionName: session.name, environment: session.environment, trainee, emailType: 'Premier e-mail', sent: true }],
  )
})

it.each([
  [UserStatus.IMPORTED, [], 'Rappel : activation du compte'],
  [UserStatus.ACTIVE, [], 'Rappel : création d’étude'],
  [UserStatus.ACTIVE, [{ emissionSources: [] }], 'Rappel : source d’émission'],
])('identifies the reminder in the rendered report', async (status, createdStudies, emailType) => {
  client.courseSession.findMany.mockResolvedValue([
    {
      ...session,
      traineeOrganizations: [
        { organizationVersion: { userAccounts: [{ environment: Environment.COURSE_BC, user: trainee }] } },
      ],
    },
  ] as never)
  client.account.findFirstOrThrow.mockResolvedValue({ ...account, status, createdStudies } as never)

  await sendCourseTraineeEmails()
  const html = await ejs.renderFile(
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
      'course-trainee-report.ejs',
    ),
    { ...send.mock.lastCall![4], t_goodDay: '', t_regards: '', t_team: '' },
  )
  expect(html).toContain(`${emailType} — e-mail envoyé`)
})

it('reports an unknown reminder type when account lookup fails', async () => {
  client.courseSession.findMany.mockResolvedValue([
    {
      ...session,
      traineeOrganizations: [
        { organizationVersion: { userAccounts: [{ environment: Environment.COURSE_BC, user: trainee }] } },
      ],
    },
  ] as never)
  client.account.findFirstOrThrow.mockRejectedValue(new Error('DB unavailable'))
  const log = jest.spyOn(console, 'error').mockImplementation(() => undefined)
  await expect(sendCourseTraineeEmails()).rejects.toThrow('Course trainee reminders failed')
  expect(send.mock.lastCall![4].results).toEqual([
    { sessionName: session.name, environment: session.environment, trainee, emailType: null, sent: false },
  ])
  log.mockRestore()
})
