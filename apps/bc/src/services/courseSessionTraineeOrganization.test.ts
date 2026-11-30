import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { CourseSessionTraineeOrganizationStatus } from '@abc-transitionbascarbone/common/db/enums'
import {
  getCourseSessionTraineeOrganizationData,
  updateCourseSessionTraineeOrganizationStatuses,
} from './courseSessionTraineeOrganization'

jest.mock('@abc-transitionbascarbone/common/db/client', () => {
  const courseSessionTraineeOrganization = { updateMany: jest.fn(), deleteMany: jest.fn() }
  const transaction = { courseSessionTraineeOrganization }
  return {
    prismaClient: {
      $transaction: jest.fn((operation) => operation(transaction)),
      courseSessionTraineeOrganization,
    },
  }
})

const mockUpdateMany = jest.mocked(prismaClient.courseSessionTraineeOrganization.updateMany)
const mockDeleteMany = jest.mocked(prismaClient.courseSessionTraineeOrganization.deleteMany)

describe('getCourseSessionTraineeOrganizationData', () => {
  const previousAccessDays = process.env.COURSE_SESSION_ACCESS_DAYS
  const session = {
    startDate: new Date('2026-11-04T00:00:00Z'),
    endDate: new Date('2026-11-06T23:59:59.999Z'),
  }

  beforeEach(() => {
    jest.useFakeTimers()
    process.env.COURSE_SESSION_ACCESS_DAYS = '7'
  })

  afterEach(() => {
    jest.useRealTimers()
    if (previousAccessDays === undefined) {
      delete process.env.COURSE_SESSION_ACCESS_DAYS
    } else {
      process.env.COURSE_SESSION_ACCESS_DAYS = previousAccessDays
    }
  })

  it.each([
    ['2026-11-03T23:59:59Z', CourseSessionTraineeOrganizationStatus.INACTIVE],
    ['2026-11-04T00:00:00Z', CourseSessionTraineeOrganizationStatus.ACTIVE],
    ['2026-11-05T12:00:00Z', CourseSessionTraineeOrganizationStatus.ACTIVE],
    ['2026-11-06T23:59:59.999Z', CourseSessionTraineeOrganizationStatus.ACTIVE],
    ['2026-11-07T00:00:00Z', CourseSessionTraineeOrganizationStatus.ACTIVE],
    ['2026-11-13T23:59:59.999Z', CourseSessionTraineeOrganizationStatus.ACTIVE],
    ['2026-11-14T00:00:00Z', CourseSessionTraineeOrganizationStatus.INACTIVE],
  ])('builds the same registration data at %s with status %s', (date, courseStatus) => {
    jest.setSystemTime(new Date(date))

    expect(getCourseSessionTraineeOrganizationData(session, 'trainee-org')).toEqual({
      organizationVersionId: 'trainee-org',
      courseStatus,
    })
    expect(session.startDate.toISOString()).toBe('2026-11-04T00:00:00.000Z')
    expect(session.endDate.toISOString()).toBe('2026-11-06T23:59:59.999Z')
  })

  it('does not extend access again when called for multiple trainees', () => {
    jest.setSystemTime(new Date('2026-11-14T00:00:00Z'))
    for (const id of ['first', 'second']) {
      expect(getCourseSessionTraineeOrganizationData(session, id).courseStatus).toBe(
        CourseSessionTraineeOrganizationStatus.INACTIVE,
      )
    }
    expect(session.endDate.toISOString()).toBe('2026-11-06T23:59:59.999Z')
  })

  it.each([
    ['2026-11-06T23:59:59.999Z', CourseSessionTraineeOrganizationStatus.ACTIVE],
    ['2026-11-07T00:00:00Z', CourseSessionTraineeOrganizationStatus.INACTIVE],
  ])('does not extend access when the duration is zero at %s', (date, status) => {
    process.env.COURSE_SESSION_ACCESS_DAYS = '0'
    jest.setSystemTime(new Date(date))
    expect(getCourseSessionTraineeOrganizationData(session, 'trainee').courseStatus).toBe(status)
  })

  it.each([
    ['2026-03-01T23:59:59.999Z', CourseSessionTraineeOrganizationStatus.ACTIVE],
    ['2026-03-02T00:00:00Z', CourseSessionTraineeOrganizationStatus.INACTIVE],
  ])('extends access across month boundaries at %s', (date, status) => {
    process.env.COURSE_SESSION_ACCESS_DAYS = '2'
    jest.setSystemTime(new Date(date))
    expect(
      getCourseSessionTraineeOrganizationData(
        {
          startDate: new Date('2026-02-01T00:00:00Z'),
          endDate: new Date('2026-02-27T23:59:59.999Z'),
        },
        'trainee',
      ).courseStatus,
    ).toBe(status)
  })

  it.each([undefined, '', '-1', '1.5', 'invalid'])('rejects invalid access duration %s', (value) => {
    if (value === undefined) {
      delete process.env.COURSE_SESSION_ACCESS_DAYS
    } else {
      process.env.COURSE_SESSION_ACCESS_DAYS = value
    }
    expect(() => getCourseSessionTraineeOrganizationData(session, 'trainee')).toThrow(
      'COURSE_SESSION_ACCESS_DAYS must be a non-negative integer',
    )
  })
})

describe('updateCourseSessionTraineeOrganizationStatuses', () => {
  const previousAccessDays = process.env.COURSE_SESSION_ACCESS_DAYS
  const now = new Date('2026-10-27T03:00:00.000Z')

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now)
    process.env.COURSE_SESSION_ACCESS_DAYS = '7'
    mockUpdateMany.mockReset().mockResolvedValue({ count: 2 } as never)
    mockDeleteMany.mockReset().mockResolvedValue({ count: 1 })
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  afterAll(() => {
    if (previousAccessDays === undefined) {
      delete process.env.COURSE_SESSION_ACCESS_DAYS
    } else {
      process.env.COURSE_SESSION_ACCESS_DAYS = previousAccessDays
    }
  })

  it('activates started sessions within the access period and deactivates future or expired ones', async () => {
    await expect(updateCourseSessionTraineeOrganizationStatuses()).resolves.toEqual({
      activated: 2,
      deactivated: 2,
    })

    expect(mockDeleteMany).toHaveBeenCalledWith({
      where: {
        courseSession: { endDate: { lt: new Date('2026-10-27T00:00:00.000Z') } },
        organizationVersion: {
          userAccounts: { none: { createdStudies: { some: {} } } },
        },
      },
    })
    expect(mockDeleteMany.mock.invocationCallOrder[0]).toBeLessThan(mockUpdateMany.mock.invocationCallOrder[0])

    expect(mockUpdateMany).toHaveBeenNthCalledWith(1, {
      where: {
        courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE,
        courseSession: {
          startDate: { lte: new Date('2026-10-27T00:00:00.000Z') },
          endDate: { gte: new Date('2026-10-20T00:00:00.000Z') },
        },
      },
      data: { courseStatus: CourseSessionTraineeOrganizationStatus.ACTIVE },
    })
    expect(mockUpdateMany).toHaveBeenNthCalledWith(2, {
      where: {
        courseStatus: CourseSessionTraineeOrganizationStatus.ACTIVE,
        OR: [
          { courseSession: { startDate: { gt: new Date('2026-10-27T00:00:00.000Z') } } },
          { courseSession: { endDate: { lt: new Date('2026-10-20T00:00:00.000Z') } } },
        ],
      },
      data: { courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE },
    })
  })

  it.each(['2026-03-01T00:00:00.000Z', '2026-03-01T23:59:59.999Z'])(
    'uses the same UTC day boundaries at %s, including across month boundaries',
    async (date) => {
      jest.setSystemTime(new Date(date))
      process.env.COURSE_SESSION_ACCESS_DAYS = '2'

      await updateCourseSessionTraineeOrganizationStatuses()

      expect(mockDeleteMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            courseSession: { endDate: { lt: new Date('2026-03-01T00:00:00.000Z') } },
          }),
        }),
      )
      expect(mockUpdateMany).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: expect.objectContaining({
            courseSession: {
              startDate: { lte: new Date('2026-03-01T00:00:00.000Z') },
              endDate: { gte: new Date('2026-02-27T00:00:00.000Z') },
            },
          }),
        }),
      )
      expect(mockUpdateMany).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              { courseSession: { startDate: { gt: new Date('2026-03-01T00:00:00.000Z') } } },
              { courseSession: { endDate: { lt: new Date('2026-02-27T00:00:00.000Z') } } },
            ],
          }),
        }),
      )
    },
  )

  it('keeps the whole final day accessible when the access duration is zero', async () => {
    process.env.COURSE_SESSION_ACCESS_DAYS = '0'

    await updateCourseSessionTraineeOrganizationStatuses()

    expect(mockUpdateMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: expect.objectContaining({
          courseSession: {
            startDate: { lte: new Date('2026-10-27T00:00:00.000Z') },
            endDate: { gte: new Date('2026-10-27T00:00:00.000Z') },
          },
        }),
      }),
    )
  })

  it('rejects an invalid access duration', async () => {
    process.env.COURSE_SESSION_ACCESS_DAYS = '-1'

    await expect(updateCourseSessionTraineeOrganizationStatuses()).rejects.toThrow(
      'COURSE_SESSION_ACCESS_DAYS must be a non-negative integer',
    )
    expect(mockUpdateMany).not.toHaveBeenCalled()
    expect(mockDeleteMany).not.toHaveBeenCalled()
  })
})
