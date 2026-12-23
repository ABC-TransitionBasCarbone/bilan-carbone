import type { CourseSession } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'

export const getCourseTraineeAccountForEmail = (
  session: Pick<CourseSession, 'id' | 'type' | 'environment'>,
  email: string,
) =>
  prismaClient.account.findFirstOrThrow({
    where: { environment: session.environment, user: { email } },
    select: {
      status: true,
      createdStudies: {
        where: { courseSessionType: session.type, sourceTemplateStudyId: null },
        select: { emissionSources: { take: 1, select: { id: true } } },
      },
      organizationVersion: {
        select: {
          traineeCourseSessions: {
            where: { courseSessionId: session.id },
            select: { courseStatus: true },
          },
        },
      },
    },
  })

export const getCourseSessionForTraineeEmail = (sessionId: string) =>
  prismaClient.courseSession.findUniqueOrThrow({
    where: { id: sessionId },
    select: {
      id: true,
      name: true,
      type: true,
      environment: true,
      code: true,
      startDate: true,
      endDate: true,
      courseOrganismId: true,
      courseOrganism: { select: { name: true, contactEmail: true } },
    },
  })

export const getCourseSessionsForTraineeReminders = (today: Date, target: Date, nextDay: Date) =>
  prismaClient.courseSession.findMany({
    where: {
      environment: { in: [Environment.COURSE_BC, Environment.COURSE_TILT] },
      endDate: { gte: target, lt: nextDay },
    },
    select: {
      id: true,
      name: true,
      type: true,
      environment: true,
      code: true,
      startDate: true,
      endDate: true,
      courseOrganism: { select: { id: true, contactEmail: true } },
      traineeOrganizations: {
        where: { createdAt: { lt: today } },
        select: {
          organizationVersion: {
            select: {
              userAccounts: {
                select: { environment: true, user: { select: { email: true, firstName: true, lastName: true } } },
              },
            },
          },
        },
      },
    },
  })
