import type { CourseSession } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { CourseSessionTraineeOrganizationStatus } from '@abc-transitionbascarbone/common/db/enums'
import { getStartOfUtcDay } from '@abc-transitionbascarbone/common/utils'

export const getCourseSessionTraineeOrganizationData = (
  session: Pick<CourseSession, 'startDate' | 'endDate'>,
  organizationVersionId: string,
) => {
  const today = getStartOfUtcDay()

  const endAccessDate = new Date(session.endDate)
  endAccessDate.setUTCDate(endAccessDate.getUTCDate() + getCourseSessionAccessDays())
  return {
    organizationVersionId,
    courseStatus:
      session.startDate <= today && endAccessDate >= today
        ? CourseSessionTraineeOrganizationStatus.ACTIVE
        : CourseSessionTraineeOrganizationStatus.INACTIVE,
  }
}

const getCourseSessionAccessDays = () => {
  const value = process.env.COURSE_SESSION_ACCESS_DAYS
  const days = Number(value)
  if (!value?.trim() || !Number.isSafeInteger(days) || days < 0) {
    throw new Error('COURSE_SESSION_ACCESS_DAYS must be a non-negative integer')
  }
  return days
}

export const updateCourseSessionTraineeOrganizationStatuses = async () => {
  const accessDays = getCourseSessionAccessDays()

  const today = getStartOfUtcDay()
  const tomorrow = new Date(today)
  tomorrow.setUTCDate(today.getUTCDate() + 1)
  const endAccessDate = new Date(today)
  endAccessDate.setUTCDate(today.getUTCDate() - accessDays)

  return prismaClient.$transaction(async (transaction) => {
    await transaction.courseSessionTraineeOrganization.deleteMany({
      where: {
        courseSession: { endDate: { lt: today } },
        organizationVersion: {
          userAccounts: { none: { createdStudies: { some: {} } } },
        },
      },
    })

    const activated = await transaction.courseSessionTraineeOrganization.updateMany({
      where: {
        courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE,
        courseSession: {
          startDate: { lte: today },
          endDate: { gte: endAccessDate },
        },
      },
      data: { courseStatus: CourseSessionTraineeOrganizationStatus.ACTIVE },
    })

    const deactivated = await transaction.courseSessionTraineeOrganization.updateMany({
      where: {
        courseStatus: CourseSessionTraineeOrganizationStatus.ACTIVE,
        OR: [{ courseSession: { startDate: { gt: today } } }, { courseSession: { endDate: { lt: endAccessDate } } }],
      },
      data: { courseStatus: CourseSessionTraineeOrganizationStatus.INACTIVE },
    })

    return { activated: activated.count, deactivated: deactivated.count }
  })
}
