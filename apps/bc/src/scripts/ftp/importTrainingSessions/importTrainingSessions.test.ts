import { createUsersWithAccount } from '@/db/user'
import { sendCourseProfessorEmail } from '@/services/courseProfessorEmails'
import { sendCourseTraineeReport, sendCourseTraineeWelcome } from '@/services/courseTraineeEmails'
import { ensureCourseProfessorCorrections } from '@/services/trainingCorrection'
import { parseWorkbook } from '@/utils/excel.utils'
import type { CourseSession, CourseSessionTraineeOrganization, Prisma } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import {
  CourseSessionTraineeOrganizationStatus,
  CourseSessionType,
  Environment,
  UserStatus,
} from '@abc-transitionbascarbone/common/db/enums'
import { sendCourseSessionsCreatedEmail } from '@abc-transitionbascarbone/common/services/email/email'
import { Client } from 'basic-ftp'
import { getJsDateFromExcel } from 'excel-date-to-js'
import fs from 'fs'
import { getCourseSessionsFromFTP, importCourseSessionsFromFTP } from './importTrainingSessions'
import { parseCourseSessionWorkbook } from './importTrainingSessionsParsing'
import { isSameSession, shouldImportCourseSessionTrainee } from './importTrainingSessionsUtils'

jest.mock('basic-ftp', () => ({
  Client: jest.fn(() => ({ access: jest.fn(), downloadTo: jest.fn(), close: jest.fn() })),
}))

jest.mock('@abc-transitionbascarbone/common/db/client', () => {
  const courseOrganism = { findMany: jest.fn() }
  const account = { findMany: jest.fn(), update: jest.fn() }
  const courseSession = { findMany: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn(), updateMany: jest.fn() }
  const courseSessionTraineeOrganization = { deleteMany: jest.fn(), findMany: jest.fn() }
  const courseSessionTraineeRemoval = { findMany: jest.fn() }
  const study = { findFirst: jest.fn().mockResolvedValue(null) }
  const transaction = { account, courseSession, courseSessionTraineeOrganization, courseSessionTraineeRemoval, study }
  return {
    prismaClient: {
      courseOrganism,
      account,
      courseSession,
      courseSessionTraineeOrganization,
      courseSessionTraineeRemoval,
      $transaction: jest.fn((operation) =>
        Array.isArray(operation) ? Promise.all(operation) : operation(transaction),
      ),
    },
  }
})

jest.mock('@/db/user', () => ({ createUsersWithAccount: jest.fn() }))
jest.mock('@/services/trainingCorrection', () => ({ ensureCourseProfessorCorrections: jest.fn() }))
jest.mock('@/services/courseProfessorEmails', () => ({
  sendCourseProfessorEmail: jest.fn(),
}))
jest.mock('@/services/courseTraineeEmails', () => ({
  sendCourseTraineeWelcome: jest.fn(async (session, trainee) => ({
    sessionName: session.name,
    environment: session.environment,
    trainee,
    emailType: 'Premier e-mail',
    sent: true,
  })),
  sendCourseTraineeReport: jest.fn(),
}))

jest.mock('@abc-transitionbascarbone/common/services/email/email', () => ({
  sendCourseSessionsCreatedEmail: jest.fn(),
}))

jest.mock('fs', () => {
  const mockedFs = {
    createWriteStream: jest.fn(),
    promises: { readFile: jest.fn() },
  }
  return { __esModule: true, default: mockedFs, ...mockedFs }
})

jest.mock('@/utils/excel.utils', () => ({
  ...jest.requireActual('@/utils/excel.utils'),
  parseWorkbook: jest.fn(),
}))

const mockFindCourseOrganisms = jest.mocked(prismaClient.courseOrganism.findMany)
const mockFindAccounts = jest.mocked(prismaClient.account.findMany)
const mockUpdateAccount = prismaClient.account.update as jest.Mock
const mockFindCourseSessions = jest.mocked(prismaClient.courseSession.findMany)
const mockUpsertCourseSession = jest.mocked<(args: Prisma.CourseSessionUpsertArgs) => Promise<CourseSession>>(
  prismaClient.courseSession.upsert,
)
const mockDeleteCourseSessions = jest.mocked(prismaClient.courseSession.deleteMany)
const mockUpdateCourseSessions = jest.mocked<
  (args: Prisma.CourseSessionUpdateManyArgs) => Promise<Prisma.BatchPayload>
>(prismaClient.courseSession.updateMany)
const mockDeleteTrainees = jest.mocked(prismaClient.courseSessionTraineeOrganization.deleteMany)
const mockFindRegistrations = jest.mocked<
  (args?: Prisma.CourseSessionTraineeOrganizationFindManyArgs) => Promise<CourseSessionTraineeOrganization[]>
>(prismaClient.courseSessionTraineeOrganization.findMany)
const mockFindTraineeRemovals = jest.mocked(prismaClient.courseSessionTraineeRemoval.findMany)
const mockCreateUsersWithAccount = jest.mocked(createUsersWithAccount)
const mockSendCourseSessionsCreatedEmail = jest.mocked(sendCourseSessionsCreatedEmail)
const mockEnsureProfessorCorrections = jest.mocked(ensureCourseProfessorCorrections)
const savedSessions: CourseSession[] = [
  {
    id: 'session-1',
    courseOrganismId: 'organism-1',
    name: 'Session Numéro 1',
    type: CourseSessionType.INITIAL,
    environment: Environment.COURSE_BC,
    startDate: getJsDateFromExcel(46277),
    endDate: new Date(getJsDateFromExcel(46377).setUTCHours(23, 59, 59, 999)),
    code: '12345678',
    professorOrganizationVersionId: 'organization-2',
    createdAt: new Date('2026-10-15'),
    updatedAt: new Date('2026-10-15'),
  },
  {
    id: 'session-2',
    courseOrganismId: 'organism-1',
    name: 'Session Numéro 2',
    type: CourseSessionType.MAITRISE,
    environment: Environment.COURSE_TILT,
    startDate: getJsDateFromExcel(46368),
    endDate: new Date(getJsDateFromExcel(46508).setUTCHours(23, 59, 59, 999)),
    code: '23456789',
    professorOrganizationVersionId: 'organization-5',
    createdAt: new Date('2026-10-15'),
    updatedAt: new Date('2026-10-15'),
  },
]
const workbook = [
  {
    name: 'Sessions',
    data: [
      ['ParcoursProg', 'Date de début ', 'Date de fin ', 'Environment', 'Type de formation'],
      ['Session Numéro 1', 46277, 46377, 'BC', 'M1'],
      ['Session Numéro 2 ', 46368, 46508, 'TILT', 'M3'],
    ],
  },
  {
    name: 'Stagiaires',
    data: [
      ['ParcoursProg', 'E-mail', 'Prénom', 'Nom'],
      ['Session Numéro 1', 'test.abc2@abc-transitionbascarbone.fr', 'Test', 'ABC'],
      ['Session Numéro 2 ', 'bc-admin-0@yopmail.com', 'Admin', 'BC'],
      ['Session Numéro 1', 'test.abc@abc-transitionbascarbone.fr', 'Test', 'ABC'],
      ['Session Numéro 2 ', 'test-formation@yopmail.com', 'Test', 'Formation'],
    ],
  },
  {
    name: 'Formateur',
    data: [
      ['ParcoursProg', 'E-mail', 'Prénom', 'Nom'],
      ['Session Numéro 1', 'onboarding@yopmail.com', 'Onboarding', 'Yopmail'],
      ['Session Numéro 2 ', 'bc-cr-admin-0@yopmail.com', 'Admin', 'CR'],
    ],
  },
]

const withParticipants = (session: CourseSession) => {
  const { sessions: participants } = parseCourseSessionWorkbook(Buffer.from('xlsx content'), session.courseOrganismId)
  const importedSession = participants.find((imported) => isSameSession(session, imported))!
  return {
    ...session,
    traineeOrganizations: importedSession.trainees.map((user) => ({
      organizationVersion: { userAccounts: [{ user }] },
    })),
    professorOrganization: importedSession.professor ? { userAccounts: [{ user: importedSession.professor }] } : null,
  }
}

describe('isSameSession', () => {
  it.each([
    { label: 'identical identity', overrides: {}, expected: true },
    { label: 'different organism', overrides: { courseOrganismId: 'other-organism' }, expected: false },
    { label: 'different name', overrides: { name: 'Other session' }, expected: false },
    { label: 'different environment', overrides: { environment: Environment.COURSE_TILT }, expected: false },
    { label: 'different type', overrides: { type: CourseSessionType.PROFESSIONNEL }, expected: true },
    {
      label: 'different dates',
      overrides: { startDate: new Date('2026-01-01'), endDate: new Date('2026-01-02') },
      expected: true,
    },
  ])('compares sessions with $label', ({ overrides, expected }) => {
    const importedSession = { ...savedSessions[0], ...overrides }

    expect(isSameSession(savedSessions[0], importedSession)).toBe(expected)
  })
})

describe('trainee import priority', () => {
  it.each([
    { importedAt: undefined, removedAt: undefined, endDate: '2026-11-06', expected: true },
    { importedAt: undefined, removedAt: '2026-11-04T10:00:00Z', endDate: '2026-11-06', expected: false },
    { importedAt: '2026-11-03', removedAt: '2026-11-04T10:00:00Z', endDate: '2026-11-06', expected: false },
    { importedAt: '2026-11-05', removedAt: '2026-11-04T10:00:00Z', endDate: '2026-11-06', expected: true },
    {
      importedAt: '2026-11-04T08:00:00Z',
      removedAt: '2026-11-04T16:00:00Z',
      endDate: '2026-11-06',
      expected: true,
    },
    {
      importedAt: '2026-11-04T18:00:00Z',
      removedAt: '2026-11-04T08:00:00Z',
      endDate: '2026-11-04T23:59:59.999Z',
      expected: false,
    },
  ])('applies the UTC day priority for $importedAt / $removedAt', ({ importedAt, removedAt, endDate, expected }) => {
    expect(
      shouldImportCourseSessionTrainee(
        importedAt ? new Date(importedAt) : undefined,
        removedAt ? new Date(removedAt) : undefined,
        new Date(endDate),
      ),
    ).toBe(expected)
  })
})

describe('getCourseSessionsFromFTP', () => {
  const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined)
  const previousAccessDays = process.env.COURSE_SESSION_ACCESS_DAYS

  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2026-01-01'))
    jest.clearAllMocks()
    process.env.COURSE_SESSION_ACCESS_DAYS = '7'
    mockEnsureProfessorCorrections.mockReset().mockResolvedValue(undefined)
    process.env.FTP_HOST = 'host'
    process.env.FTP_USER = 'user'
    process.env.FTP_PASSWORD = 'password'
    process.env.FTP_PORT = '21'
    process.env.FTP_TRAINING_SESSIONS_FILE_PATH = '/training/'
    process.env.FTP_TRAINING_SESSIONS_FILE_NAME = 'sessions.xlsx'
    mockFindCourseOrganisms.mockResolvedValue([
      {
        id: 'organism-1',
        ftpPath: 'partner-a',
        name: 'Partner A',
        contactEmail: 'contact@example.org',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ])
    jest.mocked(fs.createWriteStream).mockReturnValue('stream' as unknown as fs.WriteStream)
    jest.mocked(fs.promises.readFile).mockResolvedValue(Buffer.from('xlsx content'))
    jest.mocked(parseWorkbook).mockReturnValue(workbook)
    mockCreateUsersWithAccount.mockResolvedValue({
      newUsers: { count: 6 },
      newAccounts: { count: 6 },
    })
    mockFindAccounts.mockResolvedValue(
      [
        ['test.abc2@abc-transitionbascarbone.fr', 'Test', 'ABC', 'COURSE_BC'],
        ['test.abc@abc-transitionbascarbone.fr', 'Test', 'ABC', 'COURSE_BC'],
        ['onboarding@yopmail.com', 'Onboarding', 'Yopmail', 'COURSE_BC'],
        ['bc-admin-0@yopmail.com', 'Admin', 'BC', 'COURSE_TILT'],
        ['test-formation@yopmail.com', 'Test', 'Formation', 'COURSE_TILT'],
        ['bc-cr-admin-0@yopmail.com', 'Admin', 'CR', 'COURSE_TILT'],
      ].map(([email, firstName, lastName, environment], index) => ({
        id: `account-${index}`,
        environment: environment as Environment,
        status: UserStatus.IMPORTED,
        organizationVersionId: `organization-${index}`,
        user: { email, firstName, lastName },
      })) as never,
    )
    mockFindCourseSessions.mockReset().mockResolvedValue([])
    mockFindTraineeRemovals.mockReset().mockResolvedValue([])
    mockFindRegistrations.mockReset().mockResolvedValue([])
    mockUpsertCourseSession
      .mockReset()
      .mockResolvedValueOnce(withParticipants(savedSessions[0]))
      .mockResolvedValueOnce(withParticipants(savedSessions[1]))
    mockDeleteCourseSessions.mockResolvedValue({ count: 0 })
    mockDeleteTrainees.mockResolvedValue({ count: 0 })
    mockUpdateCourseSessions.mockResolvedValue({ count: 0 })
    mockSendCourseSessionsCreatedEmail.mockReset()
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  it('repairs professor corrections after importing sessions', async () => {
    await importCourseSessionsFromFTP()

    expect(prismaClient.$transaction).toHaveBeenCalledTimes(2)
    expect(mockEnsureProfessorCorrections).toHaveBeenCalledTimes(1)
    expect(mockEnsureProfessorCorrections).toHaveBeenCalledWith()
    expect(mockEnsureProfessorCorrections.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockUpsertCourseSession.mock.invocationCallOrder[1],
    )
  })

  it.each([false, true])('groups new and updated assignments across environments (updated: %s)', async (updated) => {
    const professor = { email: 'onboarding@yopmail.com', firstName: 'Onboarding', lastName: 'Yopmail' }
    const [, , professors] = workbook
    jest.mocked(parseWorkbook).mockReturnValue([
      workbook[0],
      workbook[1],
      {
        ...professors,
        data: [professors.data[0], professors.data[1], ['Session Numéro 2', ...Object.values(professor)]],
      },
    ])
    mockFindAccounts.mockResolvedValue(
      [
        ['test.abc2@abc-transitionbascarbone.fr', Environment.COURSE_BC],
        ['test.abc@abc-transitionbascarbone.fr', Environment.COURSE_BC],
        [professor.email, Environment.COURSE_BC],
        ['bc-admin-0@yopmail.com', Environment.COURSE_TILT],
        ['test-formation@yopmail.com', Environment.COURSE_TILT],
        [professor.email, Environment.COURSE_TILT],
      ].map(([email, environment], index) => ({
        id: `account-${index}`,
        environment,
        status: index === 2 ? UserStatus.ACTIVE : UserStatus.IMPORTED,
        organizationVersionId: `organization-${index}`,
        user: { email, firstName: 'First', lastName: 'Last' },
      })) as never,
    )
    mockUpsertCourseSession
      .mockReset()
      .mockResolvedValueOnce(withParticipants(savedSessions[0]))
      .mockResolvedValueOnce(withParticipants(savedSessions[1]))
    if (updated) {
      const previousSession = {
        ...withParticipants(savedSessions[0]),
        professorOrganization: {
          userAccounts: [{ user: { email: 'previous@example.org', firstName: 'Previous', lastName: 'Professor' } }],
        },
      }
      mockFindCourseSessions.mockResolvedValueOnce([previousSession])
    }

    await importCourseSessionsFromFTP()

    expect(sendCourseProfessorEmail).toHaveBeenCalledTimes(1)
    expect(sendCourseProfessorEmail).toHaveBeenCalledWith(
      professor.email,
      expect.arrayContaining([
        expect.objectContaining({
          name: savedSessions[0].name,
          code: savedSessions[0].code,
          status: UserStatus.ACTIVE,
        }),
        expect.objectContaining({
          name: savedSessions[1].name,
          code: savedSessions[1].code,
          status: UserStatus.IMPORTED,
        }),
      ]),
    )
    expect(jest.mocked(sendCourseProfessorEmail).mock.calls[0][1]).toHaveLength(2)
  })

  it('does not notify unchanged professors and reports email failures in the summary', async () => {
    mockFindCourseSessions.mockResolvedValueOnce([withParticipants(savedSessions[0])])
    jest.mocked(sendCourseProfessorEmail).mockRejectedValueOnce(new Error('SMTP unavailable'))
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      await importCourseSessionsFromFTP()
      expect(sendCourseProfessorEmail).toHaveBeenCalledTimes(1)
      expect(sendCourseProfessorEmail).toHaveBeenCalledWith('bc-cr-admin-0@yopmail.com', expect.any(Array))
      expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledWith(
        'contact@example.org',
        'Partner A',
        expect.any(Array),
        expect.any(Array),
        expect.any(Array),
        [
          expect.objectContaining({
            sessionName: savedSessions[1].name,
            professor: expect.objectContaining({ email: 'bc-cr-admin-0@yopmail.com' }),
            sent: false,
          }),
        ],
      )
    } finally {
      log.mockRestore()
    }
  })

  it('continues notifying other professors when an account is missing', async () => {
    const missingProfessor = { email: 'missing@example.org', firstName: 'Missing', lastName: 'Professor' }
    const first = {
      ...withParticipants(savedSessions[0]),
      professorOrganization: { userAccounts: [{ user: missingProfessor }] },
    }
    mockUpsertCourseSession
      .mockReset()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(withParticipants(savedSessions[1]))
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      await expect(importCourseSessionsFromFTP()).resolves.toEqual(expect.objectContaining({ importedSessions: 2 }))
      expect(sendCourseProfessorEmail).toHaveBeenCalledTimes(1)
      expect(sendCourseProfessorEmail).toHaveBeenCalledWith('bc-cr-admin-0@yopmail.com', expect.any(Array))
      expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledWith(
        'contact@example.org',
        'Partner A',
        expect.any(Array),
        expect.any(Array),
        expect.any(Array),
        expect.arrayContaining([
          expect.objectContaining({ professor: missingProfessor, sent: false }),
          expect.objectContaining({
            professor: expect.objectContaining({ email: 'bc-cr-admin-0@yopmail.com' }),
            sent: true,
          }),
        ]),
      )
      expect(log).toHaveBeenCalledWith(
        'Missing account for course professor email:',
        expect.objectContaining({ email: missingProfessor.email, courseSessionId: savedSessions[0].id }),
      )
    } finally {
      log.mockRestore()
    }
  })

  it.each([true, false])(
    'does not send a partial grouped email when an account is missing (first: %s)',
    async (missingFirst) => {
      const first = withParticipants(savedSessions[0])
      const second = withParticipants(savedSessions[1])
      const professor = (missingFirst ? second : first).professorOrganization!.userAccounts[0].user
      const firstWithProfessor = { ...first, professorOrganization: { userAccounts: [{ user: professor }] } }
      const secondWithProfessor = { ...second, professorOrganization: { userAccounts: [{ user: professor }] } }
      mockUpsertCourseSession
        .mockReset()
        .mockResolvedValueOnce(firstWithProfessor)
        .mockResolvedValueOnce(secondWithProfessor)
      const log = jest.spyOn(console, 'error').mockImplementation(() => undefined)
      try {
        await importCourseSessionsFromFTP()
        expect(sendCourseProfessorEmail).not.toHaveBeenCalled()
        const results = mockSendCourseSessionsCreatedEmail.mock.calls[0][5]
        expect(results).toHaveLength(2)
        expect(results).toEqual([
          expect.objectContaining({ professor, sent: false }),
          expect.objectContaining({ professor, sent: false }),
        ])
      } finally {
        log.mockRestore()
      }
    },
  )

  it('still repairs linked professors when the FTP workbook is empty', async () => {
    jest.mocked(parseWorkbook).mockReturnValue(workbook.map((sheet) => ({ ...sheet, data: sheet.data.slice(0, 1) })))
    await importCourseSessionsFromFTP()
    expect(mockUpsertCourseSession).not.toHaveBeenCalled()
    expect(mockEnsureProfessorCorrections).toHaveBeenCalledTimes(1)
  })

  it('repairs corrections after replacing the professor of an existing session', async () => {
    const previousSession = {
      ...withParticipants({ ...savedSessions[0], professorOrganizationVersionId: 'previous-organization' }),
      professorOrganization: {
        userAccounts: [{ user: { email: 'previous@example.org', firstName: 'Previous', lastName: 'Professor' } }],
      },
    }
    mockFindCourseSessions.mockResolvedValueOnce([previousSession])
    await importCourseSessionsFromFTP()
    expect(mockUpsertCourseSession.mock.calls[0][0].update.professorOrganizationVersionId).toBe('organization-2')
    expect(sendCourseProfessorEmail).toHaveBeenCalledWith('onboarding@yopmail.com', [
      expect.objectContaining({ name: savedSessions[0].name, code: savedSessions[0].code }),
    ])
    expect(mockEnsureProfessorCorrections).toHaveBeenCalledTimes(1)
    expect(mockEnsureProfessorCorrections.mock.invocationCallOrder[0]).toBeGreaterThan(
      mockUpsertCourseSession.mock.invocationCallOrder[0],
    )
  })

  it('continues the import when correction processing fails', async () => {
    const error = new Error('Cannot copy correction')
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    mockEnsureProfessorCorrections.mockRejectedValue(error)
    try {
      await expect(importCourseSessionsFromFTP()).resolves.toEqual(expect.objectContaining({ importedSessions: 2 }))
      expect(prismaClient.$transaction).toHaveBeenCalledTimes(2)
      expect(consoleErrorSpy).toHaveBeenCalledWith('Error creating correction studies for professors:', error)
      expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it.each([
    { importedDay: undefined, removedDay: '2026-12-20', expected: false },
    { importedDay: '2026-12-19', removedDay: '2026-12-20', expected: false },
    { importedDay: '2026-12-20', removedDay: '2026-12-20', expected: true },
    { importedDay: '2026-12-21', removedDay: '2026-12-20', expected: true },
    { importedDay: '2026-12-21', removedDay: '2026-12-21', expected: false },
  ])(
    'respects removal priority when importing $importedDay / $removedDay',
    async ({ importedDay, removedDay, expected }) => {
      const previous = withParticipants(savedSessions[0])
      const removedAt = new Date(removedDay)
      const importedAt = importedDay ? new Date(importedDay) : undefined
      const datedWorkbook = workbook.map((sheet) =>
        sheet.name === 'Stagiaires'
          ? {
              ...sheet,
              data: sheet.data.map((row, index) => [
                ...row,
                index === 0 ? "Date d'ajout/modification de cette ligne" : importedAt,
              ]),
            }
          : sheet,
      )
      jest.mocked(parseWorkbook).mockReturnValue(datedWorkbook)
      mockFindCourseSessions.mockResolvedValueOnce([previous])
      mockFindTraineeRemovals.mockResolvedValue([
        {
          id: '12345',
          courseSessionId: previous.id,
          organizationVersionId: 'organization-0',
          removedAt,
          createdAt: removedAt,
          updatedAt: removedAt,
        },
      ])

      await importCourseSessionsFromFTP()

      expect(mockFindTraineeRemovals).toHaveBeenCalledWith({
        where: { courseSessionId: { in: [previous.id] } },
        select: { courseSessionId: true, organizationVersionId: true, removedAt: true },
      })
      const update = mockUpsertCourseSession.mock.calls[0][0].update
      expect(update.traineeOrganizations).toEqual({
        createMany: {
          data: [
            ...(expected
              ? [
                  {
                    organizationVersionId: 'organization-0',
                    courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE,
                  },
                ]
              : []),
            {
              organizationVersionId: 'organization-1',
              courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE,
            },
          ],
          skipDuplicates: true,
        },
      })
    },
  )

  it('keeps the existing session and its trainee removals when the imported type changes', async () => {
    const previous = { ...withParticipants(savedSessions[0]), type: CourseSessionType.PROFESSIONNEL }
    const removedAt = new Date('2025-12-20')
    mockFindCourseSessions.mockResolvedValueOnce([previous])
    mockFindTraineeRemovals.mockResolvedValue([
      {
        id: '12345',
        courseSessionId: previous.id,
        organizationVersionId: 'organization-0',
        removedAt,
        createdAt: removedAt,
        updatedAt: removedAt,
      },
    ])

    const result = await importCourseSessionsFromFTP()

    expect(mockFindCourseSessions.mock.calls[0][0]?.where?.OR).toContainEqual({
      courseOrganismId: previous.courseOrganismId,
      name: previous.name,
      environment: previous.environment,
    })
    expect(mockUpsertCourseSession.mock.calls[0][0].update).toEqual(
      expect.objectContaining({
        type: CourseSessionType.INITIAL,
        traineeOrganizations: {
          createMany: {
            data: [
              {
                organizationVersionId: 'organization-1',
                courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE,
              },
            ],
            skipDuplicates: true,
          },
        },
      }),
    )
    expect(mockDeleteTrainees).not.toHaveBeenCalled()
    expect(result.importedSessions).toBe(1)
  })

  it('does not add trainees or replace existing registrations after a session ends', async () => {
    jest.setSystemTime(new Date(savedSessions[1].endDate.getTime() + 24 * 60 * 60 * 1000))

    await importCourseSessionsFromFTP()

    expect(mockUpsertCourseSession).not.toHaveBeenCalled()
    expect(mockEnsureProfessorCorrections).toHaveBeenCalledTimes(1)
  })

  it('reads and maps all three sheets from the organism FTP path', async () => {
    const { sessions, deletions } = await getCourseSessionsFromFTP()
    const ftpClient = jest.mocked(Client).mock.results[0].value

    expect(ftpClient.access).toHaveBeenCalledWith({ host: 'host', user: 'user', password: 'password', port: 21 })
    expect(ftpClient.downloadTo).toHaveBeenCalledWith(expect.anything(), '/training/partner-a/sessions.xlsx')
    expect(fs.promises.readFile).toHaveBeenCalledWith('sessions.xlsx')
    expect(parseWorkbook).toHaveBeenCalledWith(Buffer.from('xlsx content'))
    expect(ftpClient.close).toHaveBeenCalledTimes(1)
    expect(deletions).toEqual([])
    expect(sessions).toEqual([
      {
        courseOrganismId: 'organism-1',
        name: 'Session Numéro 1',
        type: CourseSessionType.INITIAL,
        startDate: getJsDateFromExcel(46277),
        endDate: savedSessions[0].endDate,
        environment: 'COURSE_BC',
        trainees: [
          { email: 'test.abc2@abc-transitionbascarbone.fr', firstName: 'Test', lastName: 'ABC' },
          { email: 'test.abc@abc-transitionbascarbone.fr', firstName: 'Test', lastName: 'ABC' },
        ],
        professor: { email: 'onboarding@yopmail.com', firstName: 'Onboarding', lastName: 'Yopmail' },
      },
      {
        courseOrganismId: 'organism-1',
        name: 'Session Numéro 2',
        type: CourseSessionType.MAITRISE,
        startDate: getJsDateFromExcel(46368),
        endDate: savedSessions[1].endDate,
        environment: 'COURSE_TILT',
        trainees: [
          { email: 'bc-admin-0@yopmail.com', firstName: 'Admin', lastName: 'BC' },
          { email: 'test-formation@yopmail.com', firstName: 'Test', lastName: 'Formation' },
        ],
        professor: { email: 'bc-cr-admin-0@yopmail.com', firstName: 'Admin', lastName: 'CR' },
      },
    ])
  })

  it('imports trainees using ParcoursProg and E-mail columns', () => {
    jest.mocked(parseWorkbook).mockReturnValue([
      workbook[0],
      {
        name: 'Stagiaires',
        data: [
          ['ParcoursProg', 'E-mail', 'Prénom', 'Nom', "Date d'ajout/modification de cette ligne"],
          ['Session Numéro 1', ' FIRST@EXAMPLE.ORG ', 'First', 'Trainee', '2026-11-03'],
          ['Session Numéro 1', 'second@example.org', 'Second', 'Trainee'],
        ],
      },
      { name: 'Formateur', data: [] },
    ])

    const { sessions } = parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1')

    expect(sessions[0].trainees).toEqual([
      { email: 'first@example.org', firstName: 'First', lastName: 'Trainee', OfUpdatedAt: new Date('2026-11-03') },
      { email: 'second@example.org', firstName: 'Second', lastName: 'Trainee' },
    ])
    expect(sessions[1].trainees).toEqual([])
  })

  it('uses only ParcoursProg and E-mail for trainees when old headers are also present', () => {
    jest.mocked(parseWorkbook).mockReturnValue([
      workbook[0],
      {
        name: 'Stagiaires',
        data: [
          ['ParcoursProg', 'E-mail', 'Prénom', 'Nom', 'Nom de la session', 'Email'],
          ['Session Numéro 1', 'trainee@example.org', 'First', 'Trainee', 'Session Numéro 2', 'old@example.org'],
        ],
      },
      { name: 'Formateur', data: [] },
    ])

    const { sessions } = parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1')

    expect(sessions[0].trainees).toEqual([{ email: 'trainee@example.org', firstName: 'First', lastName: 'Trainee' }])
    expect(sessions[1].trainees).toEqual([])
  })

  it('reports the actual missing trainee columns', () => {
    jest.mocked(parseWorkbook).mockReturnValue([
      workbook[0],
      {
        name: 'Stagiaires',
        data: [
          ['ParcoursProg', 'E-mail', 'Prénom', 'Nom'],
          ['', 'trainee@example.org', 'First', 'Trainee'],
          ['Session Numéro 1', '', 'Second', 'Trainee'],
        ],
      },
      { name: 'Formateur', data: [] },
    ])
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      const { sessions } = parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1')

      expect(sessions[0].trainees).toEqual([])
      expect(consoleErrorSpy).toHaveBeenCalledWith('Missing ParcoursProg in training sessions file')
      expect(consoleErrorSpy).toHaveBeenCalledWith('Missing E-mail in training sessions file')
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('imports a session without a professor and creates only trainee accounts', async () => {
    const [sessions, trainees, professors] = workbook
    jest.mocked(parseWorkbook).mockReturnValue([
      { ...sessions, data: sessions.data.slice(0, 2) },
      { ...trainees, data: [trainees.data[0], trainees.data[1], trainees.data[3]] },
      { ...professors, data: [] },
    ])
    mockCreateUsersWithAccount.mockResolvedValue({
      newUsers: { count: 2 },
      newAccounts: { count: 2 },
    })
    mockUpsertCourseSession
      .mockReset()
      .mockResolvedValueOnce(withParticipants({ ...savedSessions[0], professorOrganizationVersionId: null }))

    await expect(importCourseSessionsFromFTP()).resolves.toEqual({
      importedSessions: 1,
      modifiedSessions: 0,
      createdUsers: 2,
      createdAccounts: 2,
      addedTrainees: 2,
      addedProfessors: 0,
      deletedSessions: 0,
      deletedTrainees: 0,
      deletedProfessors: 0,
    })
    expect(mockEnsureProfessorCorrections).toHaveBeenCalledTimes(1)

    expect(mockCreateUsersWithAccount).toHaveBeenCalledWith(
      [
        expect.objectContaining({ email: 'test.abc2@abc-transitionbascarbone.fr' }),
        expect.objectContaining({ email: 'test.abc@abc-transitionbascarbone.fr' }),
      ],
      expect.objectContaining({ account: prismaClient.account }),
    )
    expect(mockUpsertCourseSession).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ professorOrganizationVersionId: null }),
        update: expect.not.objectContaining({ professorOrganizationVersionId: expect.anything() }),
      }),
    )
    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledWith(
      'contact@example.org',
      'Partner A',
      [expect.objectContaining({ professor: null, trainees: expect.any(Array) })],
      [],
      expect.any(Array),
      [],
    )
  })

  it('keeps existing sessions, trainees and professor when they are absent from the FTP file', async () => {
    const previous = savedSessions.map(withParticipants)
    const [sessions, trainees, professors] = workbook
    jest.mocked(parseWorkbook).mockReturnValue([
      { ...sessions, data: sessions.data.slice(0, 2) },
      { ...trainees, data: trainees.data.slice(0, 2) },
      { ...professors, data: [] },
    ])
    mockFindCourseSessions.mockResolvedValueOnce(previous)
    mockUpsertCourseSession.mockReset().mockResolvedValueOnce(previous[0])

    await importCourseSessionsFromFTP()

    expect(mockUpsertCourseSession).toHaveBeenCalledTimes(1)
    const { update } = mockUpsertCourseSession.mock.calls[0][0]
    expect(update).not.toHaveProperty('professorOrganizationVersionId')
    expect(update.traineeOrganizations).toEqual({
      createMany: {
        data: [
          { organizationVersionId: 'organization-0', courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE },
        ],
        skipDuplicates: true,
      },
    })
    expect(mockSendCourseSessionsCreatedEmail).not.toHaveBeenCalled()
  })

  it('creates a personal organization for each account and links trainees and professors to their sessions', async () => {
    mockCreateUsersWithAccount.mockResolvedValue({
      newUsers: { count: 6 },
      newAccounts: { count: 6 },
    })
    const accountEntries = [
      ['test.abc2@abc-transitionbascarbone.fr', 'Test', 'ABC', 'COURSE_BC'],
      ['test.abc@abc-transitionbascarbone.fr', 'Test', 'ABC', 'COURSE_BC'],
      ['onboarding@yopmail.com', 'Onboarding', 'Yopmail', 'COURSE_BC'],
      ['bc-admin-0@yopmail.com', 'Admin', 'BC', 'COURSE_TILT'],
      ['test-formation@yopmail.com', 'Test', 'Formation', 'COURSE_TILT'],
      ['bc-cr-admin-0@yopmail.com', 'Admin', 'CR', 'COURSE_TILT'],
    ] as const
    mockFindAccounts.mockResolvedValue(
      accountEntries.map(([email, firstName, lastName, environment], index) => ({
        id: `account-${index}`,
        email,
        environment,
        organizationVersionId: null,
        user: { email, firstName, lastName },
      })) as never,
    )
    mockUpdateAccount.mockImplementation(async ({ where }: { where: { id: string } }) => ({
      id: where.id,
      organizationVersionId: `organization-${where.id}`,
    }))
    mockFindCourseSessions.mockResolvedValue([])

    await importCourseSessionsFromFTP()

    expect(mockCreateUsersWithAccount).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          email: 'test.abc2@abc-transitionbascarbone.fr',
          firstName: 'Test',
          lastName: 'ABC',
        }),
      ]),
      expect.objectContaining({ account: prismaClient.account }),
    )
    expect(mockUpdateAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'account-0' },
        data: {
          organizationVersion: {
            create: {
              environment: 'COURSE_BC',
              organization: { create: { name: 'Test ABC' } },
            },
          },
        },
      }),
    )
    expect(mockUpsertCourseSession).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          courseOrganismId_name_environment: {
            courseOrganismId: 'organism-1',
            name: 'Session Numéro 1',
            environment: 'COURSE_BC',
          },
        },
        create: expect.objectContaining({
          professorOrganizationVersionId: 'organization-account-2',
          traineeOrganizations: {
            create: [
              {
                organizationVersionId: 'organization-account-0',
                courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE,
              },
              {
                organizationVersionId: 'organization-account-1',
                courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE,
              },
            ],
          },
        }),
        update: expect.objectContaining({
          professorOrganizationVersionId: 'organization-account-2',
          traineeOrganizations: {
            createMany: {
              data: [
                {
                  organizationVersionId: 'organization-account-0',
                  courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE,
                },
                {
                  organizationVersionId: 'organization-account-1',
                  courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE,
                },
              ],
              skipDuplicates: true,
            },
          },
        }),
      }),
    )
  })

  it('preserves existing registrations and their statuses when importing participants again', async () => {
    mockFindCourseSessions.mockResolvedValueOnce(savedSessions.map(withParticipants))

    await importCourseSessionsFromFTP()

    expect(mockUpsertCourseSession.mock.calls[0][0].update.traineeOrganizations).toEqual({
      createMany: {
        data: [
          { organizationVersionId: 'organization-0', courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE },
          { organizationVersionId: 'organization-1', courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE },
        ],
        skipDuplicates: true,
      },
    })
  })

  it.each([
    ['2026-01-01T09:00:00.000Z', CourseSessionTraineeOrganizationStatus.INACTIVE],
    [savedSessions[0].startDate.toISOString(), CourseSessionTraineeOrganizationStatus.ACTIVE],
    [
      new Date(savedSessions[0].startDate.getTime() + 9 * 60 * 60 * 1000).toISOString(),
      CourseSessionTraineeOrganizationStatus.ACTIVE,
    ],
    [savedSessions[0].endDate.toISOString(), CourseSessionTraineeOrganizationStatus.ACTIVE],
  ])('initializes only new registrations at %s with status %s', async (date, courseStatus) => {
    jest.setSystemTime(new Date(date))

    await importCourseSessionsFromFTP()

    const { create, update } = mockUpsertCourseSession.mock.calls[0][0]
    expect(create.traineeOrganizations).toEqual({
      create: ['organization-0', 'organization-1'].map((organizationVersionId) => ({
        organizationVersionId,
        courseStatus,
      })),
    })
    expect(update.traineeOrganizations).toEqual({
      createMany: {
        data: ['organization-0', 'organization-1'].map((organizationVersionId) => ({
          organizationVersionId,
          courseStatus,
        })),
        skipDuplicates: true,
      },
    })
  })

  it('allows a professor who is also a trainee', () => {
    const [sessions, trainees, professors] = workbook
    jest.mocked(parseWorkbook).mockReturnValue([
      sessions,
      {
        ...trainees,
        data: [...trainees.data, ['Session Numéro 1', 'onboarding@yopmail.com', 'Onboarding', 'Yopmail']],
      },
      professors,
    ])

    const { sessions: parsedSessions } = parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1')

    expect(parsedSessions[0]).toEqual(
      expect.objectContaining({
        trainees: expect.arrayContaining([
          { email: 'onboarding@yopmail.com', firstName: 'Onboarding', lastName: 'Yopmail' },
        ]),
        professor: { email: 'onboarding@yopmail.com', firstName: 'Onboarding', lastName: 'Yopmail' },
      }),
    )
  })

  it('sends a single email containing the saved codes and participants of all new sessions', async () => {
    await expect(importCourseSessionsFromFTP()).resolves.toEqual({
      importedSessions: 2,
      modifiedSessions: 0,
      createdUsers: 6,
      createdAccounts: 6,
      addedTrainees: 4,
      addedProfessors: 2,
      deletedSessions: 0,
      deletedTrainees: 0,
      deletedProfessors: 0,
    })

    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledTimes(1)
    expect(sendCourseTraineeWelcome).toHaveBeenCalledTimes(4)
    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledWith(
      'contact@example.org',
      'Partner A',
      [
        expect.objectContaining({
          ...savedSessions[0],
          trainees: [
            { email: 'test.abc2@abc-transitionbascarbone.fr', firstName: 'Test', lastName: 'ABC' },
            { email: 'test.abc@abc-transitionbascarbone.fr', firstName: 'Test', lastName: 'ABC' },
          ],
          professor: { email: 'onboarding@yopmail.com', firstName: 'Onboarding', lastName: 'Yopmail' },
        }),
        expect.objectContaining({
          ...savedSessions[1],
          trainees: [
            { email: 'bc-admin-0@yopmail.com', firstName: 'Admin', lastName: 'BC' },
            { email: 'test-formation@yopmail.com', firstName: 'Test', lastName: 'Formation' },
          ],
        }),
      ],
      [],
      expect.any(Array),
      expect.any(Array),
    )
  })

  it('excludes existing sessions from the email', async () => {
    mockFindCourseSessions.mockResolvedValueOnce([withParticipants(savedSessions[0])])

    await importCourseSessionsFromFTP()

    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledTimes(1)
    expect(sendCourseTraineeWelcome).toHaveBeenCalledTimes(2)
    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledWith(
      'contact@example.org',
      'Partner A',
      [expect.objectContaining({ id: 'session-2' })],
      [],
      expect.any(Array),
      expect.any(Array),
    )
  })

  it('includes failed trainee emails in the organism summary', async () => {
    jest.mocked(sendCourseTraineeWelcome).mockResolvedValueOnce({
      sessionName: savedSessions[0].name,
      environment: savedSessions[0].environment,
      trainee: { email: 'test.abc2@abc-transitionbascarbone.fr', firstName: 'Test', lastName: 'ABC' },
      emailType: 'Premier e-mail',
      sent: false,
    })

    await importCourseSessionsFromFTP()

    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledWith(
      'contact@example.org',
      'Partner A',
      expect.any(Array),
      expect.any(Array),
      expect.arrayContaining([expect.objectContaining({ sent: false })]),
      expect.any(Array),
    )
  })

  it('does not send an email when all sessions already exist', async () => {
    mockFindCourseSessions.mockResolvedValueOnce(savedSessions.map(withParticipants))

    await importCourseSessionsFromFTP()

    expect(mockSendCourseSessionsCreatedEmail).not.toHaveBeenCalled()
  })

  it('keeps each organism sessions in a separate email', async () => {
    const firstOrganism = (await mockFindCourseOrganisms())[0]
    mockFindCourseOrganisms.mockResolvedValue([
      firstOrganism,
      { ...firstOrganism, id: 'organism-2', name: 'Partner B', contactEmail: 'partner-b@example.org' },
    ])
    mockUpsertCourseSession
      .mockResolvedValueOnce(withParticipants({ ...savedSessions[0], id: 'session-3', courseOrganismId: 'organism-2' }))
      .mockResolvedValueOnce(withParticipants({ ...savedSessions[1], id: 'session-4', courseOrganismId: 'organism-2' }))

    await importCourseSessionsFromFTP()

    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledTimes(2)
    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenNthCalledWith(
      1,
      'contact@example.org',
      'Partner A',
      [
        expect.objectContaining({ id: 'session-1', courseOrganismId: 'organism-1' }),
        expect.objectContaining({ id: 'session-2', courseOrganismId: 'organism-1' }),
      ],
      [],
      expect.any(Array),
      expect.any(Array),
    )
    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenNthCalledWith(
      2,
      'partner-b@example.org',
      'Partner B',
      [
        expect.objectContaining({ id: 'session-3', courseOrganismId: 'organism-2' }),
        expect.objectContaining({ id: 'session-4', courseOrganismId: 'organism-2' }),
      ],
      [],
      expect.any(Array),
      expect.any(Array),
    )
  })

  it('reports a grouped professor failure only in the relevant organism summaries', async () => {
    const firstOrganism = (await mockFindCourseOrganisms())[0]
    mockFindCourseOrganisms.mockResolvedValue([
      firstOrganism,
      { ...firstOrganism, id: 'organism-2', name: 'Partner B', contactEmail: 'partner-b@example.org' },
    ])
    mockUpsertCourseSession
      .mockResolvedValueOnce({
        ...withParticipants({ ...savedSessions[0], id: 'session-3', courseOrganismId: 'organism-2' }),
        name: 'Autre session',
      })
      .mockResolvedValueOnce(withParticipants({ ...savedSessions[1], id: 'session-4', courseOrganismId: 'organism-2' }))
    jest.mocked(sendCourseProfessorEmail).mockRejectedValueOnce(new Error('SMTP unavailable'))
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      await importCourseSessionsFromFTP()
      expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledTimes(2)
      const firstResults = mockSendCourseSessionsCreatedEmail.mock.calls[0][5]
      const secondResults = mockSendCourseSessionsCreatedEmail.mock.calls[1][5]
      expect(firstResults).toEqual(
        expect.arrayContaining([expect.objectContaining({ sessionName: savedSessions[0].name, sent: false })]),
      )
      expect(firstResults).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ sessionName: 'Autre session' })]),
      )
      expect(secondResults).toEqual(
        expect.arrayContaining([expect.objectContaining({ sessionName: 'Autre session', sent: false })]),
      )
      expect(secondResults).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ sessionName: savedSessions[0].name })]),
      )
    } finally {
      log.mockRestore()
    }
  })

  it('sends creations and date, professor and trainee changes in the same email', async () => {
    const before = withParticipants(savedSessions[0])
    const oldProfessor = { email: 'old-professor@example.org', firstName: 'Old', lastName: 'Professor' }
    const retainedTrainee = { email: 'retained@example.org', firstName: 'Retained', lastName: 'Trainee' }
    before.startDate = new Date('2026-01-01')
    before.endDate = new Date('2026-01-02')
    before.professorOrganization = { userAccounts: [{ user: oldProfessor }] }
    before.traineeOrganizations = [
      before.traineeOrganizations[0],
      { organizationVersion: { userAccounts: [{ user: retainedTrainee }] } },
    ]
    const after = withParticipants(savedSessions[0])
    after.traineeOrganizations.push({ organizationVersion: { userAccounts: [{ user: retainedTrainee }] } })
    mockUpsertCourseSession
      .mockReset()
      .mockResolvedValueOnce(after)
      .mockResolvedValueOnce(withParticipants(savedSessions[1]))
    mockFindCourseSessions.mockResolvedValueOnce([before])

    await expect(importCourseSessionsFromFTP()).resolves.toEqual({
      importedSessions: 1,
      modifiedSessions: 1,
      createdUsers: 6,
      createdAccounts: 6,
      addedTrainees: 3,
      addedProfessors: 2,
      deletedSessions: 0,
      deletedTrainees: 0,
      deletedProfessors: 0,
    })

    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledTimes(1)
    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledWith(
      'contact@example.org',
      'Partner A',
      [expect.objectContaining({ id: 'session-2' })],
      [
        {
          name: savedSessions[0].name,
          environment: savedSessions[0].environment,
          courseOrganismId: 'organism-1',
          startDate: savedSessions[0].startDate,
          dates: [
            { label: 'Date de début', before: before.startDate, after: savedSessions[0].startDate },
            { label: 'Date de fin', before: before.endDate, after: savedSessions[0].endDate },
          ],
          professor: {
            before: oldProfessor,
            after: withParticipants(savedSessions[0]).professorOrganization?.userAccounts[0].user,
          },
          addedTrainees: [{ email: 'test.abc@abc-transitionbascarbone.fr', firstName: 'Test', lastName: 'ABC' }],
          removedTrainees: [],
        },
      ],
      expect.any(Array),
      expect.any(Array),
    )
  })

  it.each(['startDate', 'endDate', 'professor', 'trainees'] as const)(
    'sends an update-only email when only %s changes',
    async (field) => {
      const previous = savedSessions.map(withParticipants)
      if (field === 'startDate' || field === 'endDate') {
        previous[0][field] = new Date('2026-01-01')
      } else if (field === 'professor') {
        previous[0].professorOrganization = null
      } else {
        previous[0].traineeOrganizations = []
      }
      mockFindCourseSessions.mockResolvedValueOnce(previous)

      await importCourseSessionsFromFTP()

      expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledTimes(1)
      expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledWith(
        'contact@example.org',
        'Partner A',
        [],
        [expect.objectContaining({ name: savedSessions[0].name })],
        expect.any(Array),
        expect.any(Array),
      )
    },
  )

  it('ignores trainee order changes', async () => {
    const previous = savedSessions.map(withParticipants)
    previous[0].traineeOrganizations.reverse()
    mockFindCourseSessions.mockResolvedValueOnce(previous)

    await importCourseSessionsFromFTP()

    expect(mockSendCourseSessionsCreatedEmail).not.toHaveBeenCalled()
  })

  it('does not send an email if saving the sessions fails', async () => {
    const error = new Error('Database unavailable')
    mockUpsertCourseSession.mockReset().mockRejectedValueOnce(error)

    await expect(importCourseSessionsFromFTP()).rejects.toThrow(error)

    expect(mockUpsertCourseSession).toHaveBeenCalledTimes(1)
    expect(mockSendCourseSessionsCreatedEmail).not.toHaveBeenCalled()
  })

  it('logs email failures after saving the sessions without failing the import', async () => {
    const error = new Error('SMTP unavailable')
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    mockSendCourseSessionsCreatedEmail.mockRejectedValueOnce(error)
    jest.mocked(sendCourseProfessorEmail).mockRejectedValueOnce(error)

    try {
      await expect(importCourseSessionsFromFTP()).resolves.toEqual({
        importedSessions: 2,
        modifiedSessions: 0,
        createdUsers: 6,
        createdAccounts: 6,
        addedTrainees: 4,
        addedProfessors: 2,
        deletedSessions: 0,
        deletedTrainees: 0,
        deletedProfessors: 0,
      })
      expect(mockUpsertCourseSession).toHaveBeenCalledTimes(2)
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Error sending training sessions email:',
        { courseOrganismId: 'organism-1' },
        error,
      )
      expect(sendCourseTraineeReport).toHaveBeenCalledWith(
        null,
        'Échec du récapitulatif des inscriptions',
        expect.any(Array),
        expect.arrayContaining([expect.objectContaining({ sent: false })]),
      )
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('does not send an email when no sessions are imported', async () => {
    mockFindCourseOrganisms.mockResolvedValue([])

    await expect(importCourseSessionsFromFTP()).resolves.toEqual({
      importedSessions: 0,
      modifiedSessions: 0,
      createdUsers: 0,
      createdAccounts: 0,
      addedTrainees: 0,
      addedProfessors: 0,
      deletedSessions: 0,
      deletedTrainees: 0,
      deletedProfessors: 0,
    })
    expect(mockSendCourseSessionsCreatedEmail).not.toHaveBeenCalled()
  })

  it('uses the last listed professor when a session has more than one', () => {
    const [sessions, trainees, professors] = workbook
    jest.mocked(parseWorkbook).mockReturnValue([
      sessions,
      trainees,
      {
        ...professors,
        data: [...professors.data, ['Session Numéro 1', 'other@example.org', 'Other', 'Example']],
      },
    ])

    const { sessions: parsedSessions } = parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1')

    expect(parsedSessions[0].professor).toEqual({
      email: 'other@example.org',
      firstName: 'Other',
      lastName: 'Example',
    })
  })

  it('parses sessions without a professor', () => {
    const [sessions, trainees, professors] = workbook
    jest.mocked(parseWorkbook).mockReturnValue([
      sessions,
      trainees,
      {
        ...professors,
        data: [],
      },
    ])

    const { sessions: parsedSessions } = parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1')

    expect(parsedSessions).toEqual([
      expect.objectContaining({ name: 'Session Numéro 1', professor: null }),
      expect.objectContaining({ name: 'Session Numéro 2', professor: null }),
    ])
  })

  it.each([
    ['M1', CourseSessionType.INITIAL],
    ['M2', CourseSessionType.PROFESSIONNEL],
    ['M3', CourseSessionType.MAITRISE],
    [' initial ', CourseSessionType.INITIAL],
    ['professionnel', CourseSessionType.PROFESSIONNEL],
    ['maitrise', CourseSessionType.MAITRISE],
  ])('imports training type %s as %s', (input, expected) => {
    jest.mocked(parseWorkbook).mockReturnValue([
      {
        name: 'Sessions',
        data: [
          ['ParcoursProg', 'Date de début', 'Date de fin', 'Environment', 'Type de formation'],
          ['Session', 46277, 46377, 'BC', input],
        ],
      },
      { name: 'Stagiaires', data: [] },
      { name: 'Formateur', data: [] },
    ])

    expect(parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1').sessions).toEqual([
      expect.objectContaining({ type: expected }),
    ])
  })

  it.each(['M4', '', ' ', undefined, null])('rejects unknown or missing training type %s', (type) => {
    jest.mocked(parseWorkbook).mockReturnValue([
      {
        name: 'Sessions',
        data: [
          ['ParcoursProg', 'Date de début', 'Date de fin', 'Environment', 'Type de formation'],
          ['Session', 46277, 46377, 'BC', type],
        ],
      },
      { name: 'Stagiaires', data: [] },
      { name: 'Formateur', data: [] },
    ])

    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      expect(parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1')).toEqual({
        sessions: [],
        deletions: [],
      })
      expect(consoleErrorSpy).toHaveBeenCalledWith('Invalid type for training session: Session')
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it.each([
    [46277, 46278, 'Second'],
    [46278, 46277, 'First'],
    [undefined, 46277, 'Second'],
    [46277, undefined, 'First'],
    [undefined, undefined, 'Second'],
    [46277, 46277, 'Second'],
    ['2026-10-29T10:00:00Z', '2026-10-29T09:00:00Z', 'First'],
  ])('selects one session per trainee and type using dates %s and %s', (firstDate, secondDate, winner) => {
    jest.mocked(parseWorkbook).mockReturnValue([
      {
        name: 'Sessions',
        data: [
          ['ParcoursProg', 'Date de début', 'Date de fin', 'Environment', 'Type de formation'],
          ['First', 46277, 46377, 'BC', ' m1 '],
          ['Second', 46277, 46377, 'BC', 'M1'],
          ['Other type', 46277, 46377, 'BC', 'M2'],
        ],
      },
      {
        name: 'Stagiaires',
        data: [
          ['ParcoursProg', 'E-mail', 'Prénom', 'Nom', "Date d'ajout/modification de cette ligne"],
          ['First', ' TRAINEE@EXAMPLE.ORG ', 'First', 'Trainee', firstDate],
          ['Second', 'trainee@example.org', 'Second', 'Trainee', secondDate],
          ['Other type', 'trainee@example.org', 'Other', 'Trainee'],
        ],
      },
      { name: 'Formateur', data: [] },
    ])

    const { sessions } = parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1')

    expect(sessions.map(({ name, trainees }) => ({ name, emails: trainees.map(({ email }) => email) }))).toEqual([
      { name: 'First', emails: winner === 'First' ? ['trainee@example.org'] : [] },
      { name: 'Second', emails: winner === 'Second' ? ['trainee@example.org'] : [] },
      { name: 'Other type', emails: ['trainee@example.org'] },
    ])
    expect(sessions.map(({ type }) => type)).toEqual([
      CourseSessionType.INITIAL,
      CourseSessionType.INITIAL,
      CourseSessionType.PROFESSIONNEL,
    ])
  })

  it.each([
    [46278, 46277, CourseSessionType.INITIAL],
    [46277, 46278, CourseSessionType.PROFESSIONNEL],
    [undefined, undefined, CourseSessionType.PROFESSIONNEL],
  ])('selects the most recent session definition, then the lowest row', (firstDate, secondDate, type) => {
    jest.mocked(parseWorkbook).mockReturnValue([
      {
        name: 'Sessions',
        data: [
          [
            'ParcoursProg',
            'Date de début',
            'Date de fin',
            'Environment',
            'Type de formation',
            "Date d'ajout/modification de cette ligne",
          ],
          ['Session', 46277, 46377, 'BC', 'M1', firstDate],
          ['Session', 46277, 46377, 'BC', 'M2', secondDate],
        ],
      },
      { name: 'Stagiaires', data: [] },
      { name: 'Formateur', data: [] },
    ])

    expect(parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1').sessions).toEqual([
      expect.objectContaining({ name: 'Session', type }),
    ])
  })

  it('rejects invalid modification dates instead of using row order', () => {
    jest.mocked(parseWorkbook).mockReturnValue([
      workbook[0],
      {
        name: 'Stagiaires',
        data: [
          ['ParcoursProg', 'E-mail', 'Prénom', 'Nom', "Date d'ajout/modification de cette ligne"],
          ['Session Numéro 1', 'trainee@example.org', 'First', 'Trainee', 'invalid date'],
        ],
      },
      { name: 'Formateur', data: [] },
    ])

    expect(() => parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1')).toThrow(
      "Invalid Date d'ajout/modification de cette ligne in training sessions file",
    )
  })

  it('moves an existing trainee from a conflicting session, including one absent from Excel', async () => {
    const current = savedSessions.map(withParticipants)
    const previous = { ...current[0], id: 'old-session', name: 'Old session' }
    const otherType = { ...previous, id: 'other-type', type: CourseSessionType.PROFESSIONNEL }
    const otherEnvironment = { ...previous, id: 'other-environment', environment: Environment.COURSE_TILT }
    const after = { ...previous, traineeOrganizations: [] }
    mockFindCourseSessions
      .mockResolvedValueOnce([previous, otherType, otherEnvironment])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([...current, after, otherType, otherEnvironment])
    mockFindRegistrations.mockResolvedValueOnce([
      {
        id: '12345',
        courseSessionId: previous.id,
        organizationVersionId: 'organization-0',
        courseStatus: CourseSessionTraineeOrganizationStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: '12345',
        courseSessionId: previous.id,
        organizationVersionId: 'organization-1',
        courseStatus: CourseSessionTraineeOrganizationStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ])
    mockDeleteTrainees.mockResolvedValueOnce({ count: 2 })
    mockCreateUsersWithAccount.mockResolvedValue({
      newUsers: { count: 0 },
      newAccounts: { count: 0 },
    })

    await expect(importCourseSessionsFromFTP()).resolves.toEqual({
      importedSessions: 2,
      modifiedSessions: 0,
      createdUsers: 0,
      createdAccounts: 0,
      addedTrainees: 4,
      addedProfessors: 2,
      deletedSessions: 0,
      deletedTrainees: 2,
      deletedProfessors: 0,
    })
    expect(mockDeleteTrainees).toHaveBeenCalledTimes(1)
    expect(mockDeleteTrainees).toHaveBeenCalledWith({
      where: {
        courseSession: { type: CourseSessionType.INITIAL, environment: Environment.COURSE_BC },
        OR: [
          { courseSessionId: 'old-session', organizationVersionId: 'organization-0' },
          { courseSessionId: 'old-session', organizationVersionId: 'organization-1' },
        ],
      },
    })
    expect(mockUpsertCourseSession.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        create: expect.objectContaining({ type: CourseSessionType.INITIAL }),
        update: expect.objectContaining({ type: CourseSessionType.INITIAL }),
      }),
    )
    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledWith(
      'contact@example.org',
      'Partner A',
      expect.any(Array),
      [
        expect.objectContaining({
          name: 'Old session',
          removedTrainees: previous.traineeOrganizations.flatMap(({ organizationVersion }) =>
            organizationVersion.userAccounts.map(({ user }) => user),
          ),
        }),
      ],
      expect.any(Array),
      expect.any(Array),
    )
  })

  it('transfers a trainee between organisms in the same type and environment', async () => {
    const current = savedSessions.map(withParticipants)
    const previous = {
      ...current[0],
      id: 'partner-session',
      name: 'Partner session',
      courseOrganismId: 'other-organism',
    }
    mockFindCourseSessions
      .mockResolvedValueOnce([previous])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([...current, { ...previous, traineeOrganizations: [] }])
    mockFindRegistrations.mockResolvedValueOnce([
      {
        id: '12345',
        courseSessionId: previous.id,
        organizationVersionId: 'organization-0',
        courseStatus: CourseSessionTraineeOrganizationStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ])
    mockDeleteTrainees.mockResolvedValueOnce({ count: 1 })

    await expect(importCourseSessionsFromFTP()).resolves.toEqual(expect.objectContaining({ deletedTrainees: 1 }))

    expect(mockDeleteTrainees).toHaveBeenCalledWith({
      where: {
        courseSession: { type: CourseSessionType.INITIAL, environment: Environment.COURSE_BC },
        OR: [{ courseSessionId: previous.id, organizationVersionId: 'organization-0' }],
      },
    })
    expect(mockFindCourseSessions).toHaveBeenNthCalledWith(1, {
      where: {
        OR: expect.arrayContaining([
          {
            type: CourseSessionType.INITIAL,
            environment: Environment.COURSE_BC,
            traineeOrganizations: {
              some: {
                organizationVersion: {
                  userAccounts: {
                    some: {
                      user: { email: { in: expect.arrayContaining(['test.abc2@abc-transitionbascarbone.fr']) } },
                    },
                  },
                },
              },
            },
          },
        ]),
      },
      select: expect.any(Object),
    })
  })

  it('keeps the same trainee registered in BC and TILT for the same training type', () => {
    jest.mocked(parseWorkbook).mockReturnValue([
      {
        name: 'Sessions',
        data: [
          ['ParcoursProg', 'Date de début', 'Date de fin', 'Environment', 'Type de formation'],
          ['BC session', 46277, 46377, 'BC', 'M1'],
          ['TILT session', 46277, 46377, 'TILT', 'M1'],
        ],
      },
      {
        name: 'Stagiaires',
        data: [
          ['ParcoursProg', 'E-mail', 'Prénom', 'Nom', "Date d'ajout/modification de cette ligne"],
          ['BC session', 'trainee@example.com', 'Camille', 'Martin', '2026-11-03'],
          ['TILT session', 'trainee@example.com', 'Camille', 'Martin', '2026-11-04'],
        ],
      },
      { name: 'Formateur', data: [] },
    ])

    const { sessions } = parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1')

    expect(
      sessions.map(({ environment, trainees }) => ({ environment, emails: trainees.map(({ email }) => email) })),
    ).toEqual([
      { environment: Environment.COURSE_BC, emails: ['trainee@example.com'] },
      { environment: Environment.COURSE_TILT, emails: ['trainee@example.com'] },
    ])
  })

  it.each([
    { sourceFirst: false, previousType: CourseSessionType.PROFESSIONNEL, importedType: CourseSessionType.INITIAL },
    { sourceFirst: true, previousType: CourseSessionType.PROFESSIONNEL, importedType: CourseSessionType.INITIAL },
    { sourceFirst: false, previousType: CourseSessionType.INITIAL, importedType: CourseSessionType.PROFESSIONNEL },
    { sourceFirst: true, previousType: CourseSessionType.INITIAL, importedType: CourseSessionType.PROFESSIONNEL },
  ])(
    'uses the imported type for transfers from $previousType to $importedType with sourceFirst=$sourceFirst',
    async ({ sourceFirst, previousType, importedType }) => {
      const source = {
        ...withParticipants(savedSessions[0]),
        type: previousType,
        traineeOrganizations: withParticipants(savedSessions[0]).traineeOrganizations.slice(0, 1),
      }
      const target = {
        ...source,
        id: 'target-session',
        name: 'Target session',
        type: CourseSessionType.INITIAL,
        traineeOrganizations: [],
      }
      const sourceRow = [source.name, 46277, 46377, 'BC', importedType]
      const targetRow = [target.name, 46277, 46377, 'BC', 'M1']
      jest.mocked(parseWorkbook).mockReturnValue([
        {
          name: 'Sessions',
          data: [workbook[0].data[0], ...(sourceFirst ? [sourceRow, targetRow] : [targetRow, sourceRow])],
        },
        {
          name: 'Stagiaires',
          data: [workbook[1].data[0], [target.name, 'test.abc2@abc-transitionbascarbone.fr', 'Test', 'ABC']],
        },
        { name: 'Formateur', data: [] },
      ])
      mockFindCourseSessions.mockResolvedValueOnce([source, target])
      let currentSourceType = previousType
      mockUpdateCourseSessions.mockImplementationOnce(async () => {
        currentSourceType = importedType
        return { count: 1 }
      })
      mockFindRegistrations.mockImplementation(async () =>
        currentSourceType === CourseSessionType.INITIAL
          ? [
              {
                id: '1234',
                courseSessionId: source.id,
                organizationVersionId: 'organization-0',
                courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE,
                createdAt: new Date(),
                updatedAt: new Date(),
              },
            ]
          : [],
      )
      mockUpsertCourseSession.mockReset().mockImplementation(async ({ where }) => {
        if (where.courseOrganismId_name_environment?.name === source.name) {
          currentSourceType = importedType
          return { ...source, type: importedType }
        }
        return target
      })
      mockDeleteTrainees.mockResolvedValue({ count: 1 })

      const result = await importCourseSessionsFromFTP()

      expect(mockUpdateCourseSessions).toHaveBeenCalledWith({
        where: { id: source.id },
        data: { type: importedType },
      })
      expect(result.deletedTrainees).toBe(importedType === CourseSessionType.INITIAL ? 1 : 0)
      expect(mockDeleteTrainees).toHaveBeenCalledTimes(importedType === CourseSessionType.INITIAL ? 1 : 0)
    },
  )

  it('removes the losing registration when both sessions are present in Excel', async () => {
    jest.mocked(parseWorkbook).mockReturnValue([
      {
        name: 'Sessions',
        data: [
          ['ParcoursProg', 'Date de début', 'Date de fin', 'Environment', 'Type de formation'],
          ['Session Numéro 1', 46277, 46377, 'BC', 'M1'],
          ['Session Numéro 2', 46368, 46508, 'BC', 'M1'],
        ],
      },
      {
        name: 'Stagiaires',
        data: [
          ['ParcoursProg', 'E-mail', 'Prénom', 'Nom'],
          ['Session Numéro 1', 'test.abc2@abc-transitionbascarbone.fr', 'Test', 'ABC'],
          ['Session Numéro 2', 'test.abc2@abc-transitionbascarbone.fr', 'Test', 'ABC'],
        ],
      },
      { name: 'Formateur', data: [] },
    ])
    const first = withParticipants(savedSessions[0])
    const second = withParticipants({
      ...savedSessions[1],
      environment: Environment.COURSE_BC,
      type: CourseSessionType.INITIAL,
    })
    const before = { ...first, traineeOrganizations: second.traineeOrganizations }
    mockFindCourseSessions
      .mockResolvedValueOnce([before, { ...second, traineeOrganizations: [] }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([first, second])
    mockUpsertCourseSession.mockReset().mockResolvedValueOnce(first).mockResolvedValueOnce(second)
    mockDeleteTrainees.mockResolvedValueOnce({ count: 1 })
    mockFindRegistrations.mockResolvedValueOnce([
      {
        id: '12345',
        courseSessionId: first.id,
        organizationVersionId: 'organization-0',
        courseStatus: CourseSessionTraineeOrganizationStatus.ACTIVE,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ])
    mockCreateUsersWithAccount.mockResolvedValue({ newUsers: { count: 0 }, newAccounts: { count: 0 } })

    await expect(importCourseSessionsFromFTP()).resolves.toEqual({
      importedSessions: 0,
      modifiedSessions: 0,
      createdUsers: 0,
      createdAccounts: 0,
      addedTrainees: 1,
      addedProfessors: 0,
      deletedSessions: 0,
      deletedTrainees: 1,
      deletedProfessors: 0,
    })
    expect(mockDeleteTrainees).toHaveBeenCalledWith({
      where: {
        courseSession: { type: CourseSessionType.INITIAL, environment: Environment.COURSE_BC },
        OR: [{ courseSessionId: first.id, organizationVersionId: 'organization-0' }],
      },
    })
    expect(mockUpsertCourseSession.mock.calls[0][0].update?.traineeOrganizations).toEqual({
      createMany: { data: [], skipDuplicates: true },
    })
    expect(mockFindCourseSessions).toHaveBeenNthCalledWith(1, {
      where: {
        OR: expect.arrayContaining([
          {
            type: CourseSessionType.INITIAL,
            environment: Environment.COURSE_BC,
            traineeOrganizations: {
              some: {
                organizationVersion: {
                  userAccounts: { some: { user: { email: { in: ['test.abc2@abc-transitionbascarbone.fr'] } } } },
                },
              },
            },
          },
        ]),
      },
      select: expect.any(Object),
    })
  })

  it.each([
    [46277.75, 46377.5],
    [new Date('2026-09-12T18:00:00.000Z'), new Date('2026-12-21T12:00:00.000Z')],
    ['2026-09-12T18:00:00.000Z', '2026-12-21T12:00:00.000Z'],
    ['2026-10-28T18:00:00.000Z', '2026-10-28T09:00:00.000Z'],
  ])('normalizes session dates to the start and end of their UTC days for %s and %s', (startDate, endDate) => {
    jest.mocked(parseWorkbook).mockReturnValue([
      {
        name: 'Sessions',
        data: [
          ['ParcoursProg', 'Date de début', 'Date de fin', 'Environment', 'Type de formation'],
          ['Session', startDate, endDate, 'BC', 'M1'],
        ],
      },
      { name: 'Stagiaires', data: [] },
      { name: 'Formateur', data: [] },
    ])

    const {
      sessions: [session],
    } = parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1')
    const expectedStart = typeof startDate === 'number' ? getJsDateFromExcel(startDate) : new Date(startDate)
    const expectedEnd = typeof endDate === 'number' ? getJsDateFromExcel(endDate) : new Date(endDate)
    expectedStart.setUTCHours(0, 0, 0, 0)
    expectedEnd.setUTCHours(23, 59, 59, 999)

    expect(session.startDate).toEqual(expectedStart)
    expect(session.endDate).toEqual(expectedEnd)
    if (startDate instanceof Date && endDate instanceof Date) {
      expect(startDate.getUTCHours()).toBe(18)
      expect(endDate.getUTCHours()).toBe(12)
    }
  })

  it('imports sessions throughout their final UTC day', async () => {
    jest.setSystemTime(savedSessions[1].endDate)
    mockUpsertCourseSession.mockReset().mockResolvedValueOnce(withParticipants(savedSessions[1]))

    await expect(importCourseSessionsFromFTP()).resolves.toEqual({
      importedSessions: 1,
      modifiedSessions: 0,
      createdUsers: 6,
      createdAccounts: 6,
      addedTrainees: 2,
      addedProfessors: 1,
      deletedSessions: 0,
      deletedTrainees: 0,
      deletedProfessors: 0,
    })
    expect(mockUpsertCourseSession).toHaveBeenCalledTimes(1)
  })

  it('normalizes deletion rows', () => {
    jest.mocked(parseWorkbook).mockReturnValue([
      workbook[0],
      workbook[1],
      workbook[2],
      {
        name: ' A supprimer ',
        data: [
          ['Type', 'ParcoursProg', 'E-mail'],
          [' Stagiaire ', ' Session Numéro 1 ', ' TEST.ABC2@ABC-TRANSITIONBASCARBONE.FR '],
          ['Formateur', 'Session Numéro 1', 'onboarding@yopmail.com'],
          ['Session', 'Session Numéro 2'],
          [],
          [' ', '', ''],
        ],
      },
    ])

    const result = parseCourseSessionWorkbook(Buffer.from('xlsx content'), 'organism-1')

    expect(result).toEqual({
      sessions: [
        expect.objectContaining({
          name: 'Session Numéro 1',
          trainees: [{ email: 'test.abc@abc-transitionbascarbone.fr', firstName: 'Test', lastName: 'ABC' }],
          professor: null,
        }),
      ],
      deletions: [
        {
          courseOrganismId: 'organism-1',
          name: 'Session Numéro 1',
          type: 'stagiaire',
          email: 'test.abc2@abc-transitionbascarbone.fr',
        },
        {
          courseOrganismId: 'organism-1',
          name: 'Session Numéro 1',
          type: 'formateur',
          email: 'onboarding@yopmail.com',
        },
        { courseOrganismId: 'organism-1', name: 'Session Numéro 2', type: 'session' },
      ],
    })
  })

  it.each([
    [['Autre', 'Session Numéro 1', 'trainee@example.org'], 'Unsupported training deletion type: autre'],
    [['Stagiaire', 'Session Numéro 1'], 'Missing E-mail in training sessions file'],
    [['Formateur', 'Session Numéro 1'], 'Missing E-mail in training sessions file'],
    [['Session'], 'Missing ParcoursProg in training sessions file'],
    [['', 'Session Numéro 1'], 'Missing Type in training sessions file'],
  ])('logs and ignores invalid deletion row %j while importing valid sessions', async (row, message) => {
    jest
      .mocked(parseWorkbook)
      .mockReturnValue([...workbook, { name: 'A supprimer', data: [['Type', 'ParcoursProg', 'E-mail'], row] }])
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      await expect(importCourseSessionsFromFTP()).resolves.toEqual(expect.objectContaining({ importedSessions: 2 }))
      expect(consoleErrorSpy).toHaveBeenCalledWith(message)
      expect(mockCreateUsersWithAccount).toHaveBeenCalled()
      expect(prismaClient.$transaction).toHaveBeenCalled()
      expect(mockUpsertCourseSession).toHaveBeenCalledTimes(2)
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('removes only the requested trainee and professor links and emails the final state', async () => {
    const previous = savedSessions.map(withParticipants)
    const after = {
      ...previous[0],
      traineeOrganizations: previous[0].traineeOrganizations.slice(1),
      professorOrganization: null,
      professorOrganizationVersionId: null,
    }
    jest.mocked(parseWorkbook).mockReturnValue([
      ...workbook,
      {
        name: 'A supprimer',
        data: [
          ['Type', 'ParcoursProg', 'E-mail'],
          ['Stagiaire', 'Session Numéro 1', 'test.abc2@abc-transitionbascarbone.fr'],
          ['Formateur', 'Session Numéro 1', 'onboarding@yopmail.com'],
        ],
      },
    ])
    mockFindCourseSessions
      .mockResolvedValueOnce(previous)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([after, previous[1]])
    mockUpsertCourseSession.mockReset().mockResolvedValueOnce(after).mockResolvedValueOnce(previous[1])
    mockDeleteTrainees.mockResolvedValueOnce({ count: 1 })
    mockUpdateCourseSessions.mockResolvedValueOnce({ count: 1 })

    await expect(importCourseSessionsFromFTP()).resolves.toEqual({
      importedSessions: 0,
      modifiedSessions: 0,
      createdUsers: 6,
      createdAccounts: 6,
      addedTrainees: 0,
      addedProfessors: 0,
      deletedSessions: 0,
      deletedTrainees: 1,
      deletedProfessors: 1,
    })

    expect(mockDeleteTrainees).toHaveBeenCalledWith({
      where: {
        courseSession: { courseOrganismId: 'organism-1', name: 'Session Numéro 1' },
        organizationVersion: {
          userAccounts: { some: { user: { email: 'test.abc2@abc-transitionbascarbone.fr' } } },
        },
      },
    })
    expect(mockUpdateCourseSessions).toHaveBeenCalledWith({
      where: {
        courseOrganismId: 'organism-1',
        name: 'Session Numéro 1',
        professorOrganization: { userAccounts: { some: { user: { email: 'onboarding@yopmail.com' } } } },
      },
      data: { professorOrganizationVersionId: null },
    })
    expect(mockDeleteCourseSessions).not.toHaveBeenCalled()
    const createdEmails = mockCreateUsersWithAccount.mock.calls[0][0].map(({ email }) => email)
    expect(createdEmails).not.toContain('test.abc2@abc-transitionbascarbone.fr')
    expect(createdEmails).not.toContain('onboarding@yopmail.com')
    expect(mockUpsertCourseSession.mock.calls[0][0].update).toEqual(
      expect.objectContaining({
        traineeOrganizations: {
          createMany: {
            data: [
              {
                organizationVersionId: 'organization-1',
                courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE,
              },
            ],
            skipDuplicates: true,
          },
        },
      }),
    )
    expect(mockUpsertCourseSession.mock.calls[0][0].update).not.toHaveProperty('professorOrganizationVersionId')
    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledWith(
      'contact@example.org',
      'Partner A',
      [],
      [
        expect.objectContaining({
          professor: { before: previous[0].professorOrganization?.userAccounts[0].user, after: null },
          removedTrainees: [{ email: 'test.abc2@abc-transitionbascarbone.fr', firstName: 'Test', lastName: 'ABC' }],
        }),
      ],
      expect.any(Array),
      [],
    )
  })

  it('deletes empty sessions and closes sessions with attendance or sent corrections', async () => {
    jest.setSystemTime(new Date('2026-11-19T13:00:00Z'))
    const endDate = new Date('2026-11-05T13:00:00Z')
    const emptyCount = { traineeOrganizations: 0, traineeRemovals: 0, correctionDeliveries: 0 }
    const first = {
      ...withParticipants(savedSessions[0]),
      startDate: endDate,
      endDate: new Date('2026-11-20T00:00:00Z'),
      _count: { ...emptyCount, traineeOrganizations: 1 },
    }
    const second = {
      ...withParticipants(savedSessions[1]),
      startDate: new Date('2026-11-06T00:00:00Z'),
      endDate: new Date('2026-11-20T00:00:00Z'),
      _count: { ...emptyCount, correctionDeliveries: 1 },
    }
    const empty = { ...first, id: 'empty-session', environment: Environment.COURSE_TILT, _count: emptyCount }
    mockFindCourseSessions
      .mockResolvedValueOnce([first, second, empty])
      .mockResolvedValueOnce([first, empty])
      .mockResolvedValueOnce([second])
      .mockResolvedValueOnce([
        { ...first, endDate },
        { ...second, endDate, startDate: new Date('2026-11-04T00:00:00Z') },
      ])
    mockUpdateCourseSessions.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 1 })
    mockDeleteCourseSessions.mockResolvedValueOnce({ count: 1 })
    jest.mocked(parseWorkbook).mockReturnValue([
      ...workbook,
      {
        name: 'A supprimer',
        data: [
          ['Type', 'ParcoursProg', 'E-mail'],
          ['Stagiaire', first.name, 'test.abc2@abc-transitionbascarbone.fr'],
          ['Session', 'Session Numéro 1'],
          ['Sessions', 'Session Numéro 2'],
        ],
      },
    ])

    await expect(importCourseSessionsFromFTP()).resolves.toEqual({
      importedSessions: 0,
      modifiedSessions: 0,
      createdUsers: 0,
      createdAccounts: 0,
      addedTrainees: 0,
      addedProfessors: 0,
      deletedSessions: 3,
      deletedTrainees: 0,
      deletedProfessors: 0,
    })

    expect(mockUpdateCourseSessions.mock.calls).toEqual([
      [{ where: { id: first.id, endDate: { gt: endDate } }, data: { endDate } }],
      [
        {
          where: { id: second.id, endDate: { gt: endDate } },
          data: { endDate, startDate: new Date('2026-11-04T13:00:00Z') },
        },
      ],
    ])
    expect(mockDeleteCourseSessions.mock.calls).toEqual([[{ where: { id: empty.id } }]])
    expect(mockDeleteTrainees).not.toHaveBeenCalled()
    expect(mockSendCourseSessionsCreatedEmail).not.toHaveBeenCalled()
    expect(mockCreateUsersWithAccount).not.toHaveBeenCalled()
    expect(mockFindAccounts).not.toHaveBeenCalled()
    expect(mockUpsertCourseSession).not.toHaveBeenCalled()
  })

  it('processes deletion-only files for ended sessions and does not notify twice', async () => {
    const before = withParticipants(savedSessions[0])
    const after = { ...before, traineeOrganizations: before.traineeOrganizations.slice(1) }
    jest.setSystemTime(new Date('2030-01-01'))
    jest.mocked(parseWorkbook).mockReturnValue([
      ...workbook.map((sheet) => ({ ...sheet, data: sheet.data.slice(0, 1) })),
      {
        name: 'A supprimer',
        data: [
          ['Type', 'ParcoursProg', 'E-mail'],
          ['Stagiaire', before.name, 'test.abc2@abc-transitionbascarbone.fr'],
        ],
      },
    ])
    mockFindCourseSessions
      .mockResolvedValueOnce([before])
      .mockResolvedValueOnce([after])
      .mockResolvedValueOnce([after])
      .mockResolvedValueOnce([after])
    mockDeleteTrainees.mockResolvedValueOnce({ count: 1 })

    await expect(importCourseSessionsFromFTP()).resolves.toEqual({
      importedSessions: 0,
      modifiedSessions: 0,
      createdUsers: 0,
      createdAccounts: 0,
      addedTrainees: 0,
      addedProfessors: 0,
      deletedSessions: 0,
      deletedTrainees: 1,
      deletedProfessors: 0,
    })
    await importCourseSessionsFromFTP()

    expect(mockDeleteTrainees).toHaveBeenCalledTimes(2)
    expect(mockCreateUsersWithAccount).not.toHaveBeenCalled()
    expect(mockUpsertCourseSession).not.toHaveBeenCalled()
    expect(mockSendCourseSessionsCreatedEmail).toHaveBeenCalledTimes(1)
  })

  it('propagates deletion failures without importing or sending a success email', async () => {
    jest.mocked(parseWorkbook).mockReturnValue([
      ...workbook,
      {
        name: 'A supprimer',
        data: [
          ['Type', 'ParcoursProg', 'E-mail'],
          ['Session', 'Session Numéro 1'],
        ],
      },
    ])
    const empty = {
      ...savedSessions[0],
      _count: { traineeOrganizations: 0, traineeRemovals: 0, correctionDeliveries: 0 },
    }
    mockFindCourseSessions.mockResolvedValueOnce([]).mockResolvedValueOnce([empty])
    mockDeleteCourseSessions.mockRejectedValueOnce(new Error('Deletion failed'))

    await expect(importCourseSessionsFromFTP()).rejects.toThrow('Deletion failed')

    expect(mockUpsertCourseSession).not.toHaveBeenCalled()
    expect(mockSendCourseSessionsCreatedEmail).not.toHaveBeenCalled()
  })

  afterAll(() => {
    consoleLogSpy.mockRestore()
    if (previousAccessDays === undefined) {
      delete process.env.COURSE_SESSION_ACCESS_DAYS
    } else {
      process.env.COURSE_SESSION_ACCESS_DAYS = previousAccessDays
    }
  })
})
