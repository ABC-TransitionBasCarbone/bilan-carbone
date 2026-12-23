import type { CourseSession } from '@abc-transitionbascarbone/common/db'
import { Environment, UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import { assertEmailAccepted, sendEmail } from '@abc-transitionbascarbone/common/services/email/send'
import { formatDateFr } from '@abc-transitionbascarbone/common/utils'
import { getEnvVar } from '@abc-transitionbascarbone/common/utils/environment'
import { EnvironmentNames, getEnvRoute } from '@abc-transitionbascarbone/common/utils/environments'

export type ProfessorSession = Pick<CourseSession, 'name' | 'environment' | 'startDate' | 'endDate' | 'code'> & {
  status: UserStatus
}

export const sendCourseProfessorEmail = async (email: string, sessions: ProfessorSession[]) => {
  const baseUrl = process.env.NEXTAUTH_URL
  if (!baseUrl) {
    throw new Error('NEXTAUTH_URL is not configured')
  }
  if (!sessions.length) {
    throw new Error('No sessions for professor email')
  }
  const result = await sendEmail(sessions[0].environment, [email], 'Vos sessions de formation', 'course-professor', {
    sessions: sessions.map((session) => ({
      ...session,
      environmentName: EnvironmentNames[session.environment],
      startDate: formatDateFr(session.startDate),
      endDate: formatDateFr(session.endDate),
      link: new URL(getEnvRoute('login', session.environment), baseUrl).toString(),
      active: session.status === UserStatus.ACTIVE,
      suspended: session.status === UserStatus.SUSPENDED,
    })),
  })
  assertEmailAccepted(result)
}

export const sendCourseProfessorFailureReport = async (failures: { email: string; sessions: ProfessorSession[] }[]) => {
  const support = await getEnvVar('SUPPORT_EMAIL', Environment.BC)
  if (!support) {
    throw new Error('SUPPORT_EMAIL is not configured')
  }
  const result = await sendEmail(
    Environment.BC,
    [support],
    'Échec de l’envoi des e-mails aux formateurs',
    'course-professor-failures',
    { failures },
  )
  assertEmailAccepted(result)
}
