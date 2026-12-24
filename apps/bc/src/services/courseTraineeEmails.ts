import {
  getCourseSessionForTraineeEmail,
  getCourseSessionsForTraineeReminders,
  getCourseTraineeAccountForEmail,
} from '@/db/courseTraineeEmails'
import type { CourseSession, User } from '@abc-transitionbascarbone/common/db'
import {
  CourseSessionTraineeOrganizationStatus,
  Environment,
  UserStatus,
} from '@abc-transitionbascarbone/common/db/enums'
import {
  sendCourseSessionsCreatedEmail,
  type CourseProfessorEmailResult,
  type CourseTraineeEmailResult,
} from '@abc-transitionbascarbone/common/services/email/email'
import { assertEmailAccepted, sendEmail } from '@abc-transitionbascarbone/common/services/email/send'
import { formatDateFr, getStartOfUtcDay } from '@abc-transitionbascarbone/common/utils'
import { getEnvVar } from '@abc-transitionbascarbone/common/utils/environment'
import { getEnvRoute } from '@abc-transitionbascarbone/common/utils/environments'

type Session = Pick<CourseSession, 'id' | 'name' | 'type' | 'environment' | 'code' | 'startDate' | 'endDate'>
type Trainee = Pick<User, 'email' | 'firstName' | 'lastName'>

const getReminderDays = () => {
  const value = process.env.COURSE_TRAINEE_REMINDER_DAYS
  const days = Number(value)
  if (!value?.trim() || !Number.isSafeInteger(days) || days < 0) {
    throw new Error('COURSE_TRAINEE_REMINDER_DAYS must be a non-negative integer')
  }
  return days
}

const sendTraineeEmail = async (
  session: Session,
  trainee: Trainee,
  welcome: boolean,
): Promise<Pick<CourseTraineeEmailResult, 'emailType' | 'sent'> | null> => {
  const baseUrl = process.env.NEXTAUTH_URL
  if (!baseUrl) {
    throw new Error('NEXTAUTH_URL is not configured')
  }
  const account = await getCourseTraineeAccountForEmail(session, trainee.email)
  if (account.status === UserStatus.SUSPENDED) {
    throw new Error('Trainee account is suspended')
  }
  const active = account.status === UserStatus.ACTIVE
  const hasStudy = account.createdStudies.length > 0
  const hasSource = account.createdStudies.some(({ emissionSources }) => emissionSources.length > 0)
  if (!welcome && active && hasStudy && hasSource) {
    return null
  }

  const emailType = welcome
    ? 'Premier e-mail'
    : !active
      ? 'Rappel : activation du compte'
      : !hasStudy
        ? 'Rappel : création d’étude'
        : 'Rappel : source d’émission'
  const today = getStartOfUtcDay()
  const end = getStartOfUtcDay(session.endDate)
  const limit = new Date(today)
  limit.setUTCDate(limit.getUTCDate() + getReminderDays())
  if (Number.isNaN(limit.getTime())) {
    throw new Error('COURSE_TRAINEE_REMINDER_DAYS is too large')
  }
  try {
    const result = await sendEmail(
      session.environment,
      [trainee.email],
      welcome ? 'Votre accès à votre espace de formation' : 'Préparez votre séance de formation',
      'course-trainee',
      {
        welcome,
        near: end >= today && end <= limit,
        active,
        hasStudy,
        hasSource,
        canCreateStudy:
          account.organizationVersion?.traineeCourseSessions.some(
            ({ courseStatus }) => courseStatus === CourseSessionTraineeOrganizationStatus.ACTIVE,
          ) ?? false,
        startDate: formatDateFr(session.startDate),
        endDate: formatDateFr(session.endDate),
        code: session.code,
        link: new URL(getEnvRoute('login', session.environment), baseUrl).toString(),
      },
    )
    assertEmailAccepted(result)
    return { emailType, sent: true }
  } catch (error) {
    console.error('Error sending course trainee email:', { sessionId: session.id, email: trainee.email }, error)
    return { emailType, sent: false }
  }
}

export const sendCourseTraineeWelcome = async (
  session: Session,
  trainee: Trainee,
): Promise<CourseTraineeEmailResult> => {
  try {
    const result = await sendTraineeEmail(session, trainee, true)
    if (!result) {
      throw new Error('Welcome email was unexpectedly skipped')
    }
    return { sessionName: session.name, environment: session.environment, trainee, ...result }
  } catch (error) {
    console.error('Error sending course trainee welcome:', { sessionId: session.id, email: trainee.email }, error)
    return {
      sessionName: session.name,
      environment: session.environment,
      trainee,
      emailType: 'Premier e-mail',
      sent: false,
    }
  }
}

export const sendCourseTraineeReport = async (
  contactEmail: string | null,
  subject: string,
  results: CourseTraineeEmailResult[],
  professorEmailResults: CourseProfessorEmailResult[] = [],
) => {
  const support = await getEnvVar('SUPPORT_EMAIL', Environment.BC)
  if (!support) {
    throw new Error('SUPPORT_EMAIL is not configured')
  }
  const result = await sendEmail(
    Environment.BC,
    [...new Set([support, ...(contactEmail ? [contactEmail] : [])])],
    subject,
    'course-trainee-report',
    {
      results,
      professorEmailResults,
    },
  )
  assertEmailAccepted(result)
}

export const sendManualCourseTraineeWelcome = async (sessionId: string, trainee: Trainee) => {
  const session = await getCourseSessionForTraineeEmail(sessionId)
  const result = await sendCourseTraineeWelcome(session, trainee)
  await sendCourseSessionsCreatedEmail(
    session.courseOrganism.contactEmail,
    session.courseOrganism.name,
    [],
    [
      {
        name: session.name,
        environment: session.environment,
        startDate: session.startDate,
        courseOrganismId: session.courseOrganismId,
        dates: [],
        professor: null,
        addedTrainees: [trainee],
        removedTrainees: [],
      },
    ],
    [result],
  )
}

const getReminderSessions = async (today: Date) => {
  const target = new Date(today)
  target.setUTCDate(target.getUTCDate() + getReminderDays())
  if (Number.isNaN(target.getTime())) {
    throw new Error('COURSE_TRAINEE_REMINDER_DAYS is too large')
  }
  const nextDay = new Date(target)
  nextDay.setUTCDate(nextDay.getUTCDate() + 1)
  return getCourseSessionsForTraineeReminders(today, target, nextDay)
}

export const sendCourseTraineeEmails = async () => {
  const today = getStartOfUtcDay()
  let sessions: Awaited<ReturnType<typeof getReminderSessions>>
  try {
    sessions = await getReminderSessions(today)
  } catch (error) {
    console.error('Error preparing course trainee reminders:', error)
    try {
      await sendCourseTraineeReport(null, 'Échec de la préparation des rappels de formation', [])
    } catch (supportError) {
      console.error('Error notifying support about course trainee reminders:', supportError)
    }
    throw error
  }
  const reports = new Map<string, { contactEmail: string; results: CourseTraineeEmailResult[] }>()
  for (const session of sessions) {
    for (const { organizationVersion } of session.traineeOrganizations) {
      for (const account of organizationVersion.userAccounts) {
        if (account.environment !== session.environment) {
          continue
        }
        let result: Pick<CourseTraineeEmailResult, 'emailType' | 'sent'> | null
        try {
          result = await sendTraineeEmail(session, account.user, false)
        } catch (error) {
          console.error(
            'Error sending course trainee reminder:',
            { sessionId: session.id, email: account.user.email },
            error,
          )
          const report = reports.get(session.courseOrganism.id) ?? {
            contactEmail: session.courseOrganism.contactEmail,
            results: [],
          }
          report.results.push({
            sessionName: session.name,
            environment: session.environment,
            trainee: account.user,
            emailType: null,
            sent: false,
          })
          reports.set(session.courseOrganism.id, report)
          continue
        }
        if (result) {
          const report = reports.get(session.courseOrganism.id) ?? {
            contactEmail: session.courseOrganism.contactEmail,
            results: [],
          }
          report.results.push({
            sessionName: session.name,
            environment: session.environment,
            trainee: account.user,
            ...result,
          })
          reports.set(session.courseOrganism.id, report)
        }
      }
    }
  }
  let failures = 0
  for (const report of reports.values()) {
    if (report.results.some(({ sent }) => !sent)) {
      failures++
    }
    try {
      await sendCourseTraineeReport(
        report.contactEmail,
        'Rappels des formations : récapitulatif des envois',
        report.results,
      )
    } catch (error) {
      failures++
      console.error('Error sending course trainee reminder report:', error)
      try {
        await sendCourseTraineeReport(null, 'Échec du récapitulatif des rappels de formation', report.results)
      } catch (supportError) {
        console.error('Error notifying support about the reminder report:', supportError)
      }
    }
  }
  if (failures) {
    throw new Error(`Course trainee reminders failed for ${failures} report(s)`)
  }
}
