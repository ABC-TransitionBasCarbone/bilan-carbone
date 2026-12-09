import { correctionShareSessionDates } from '@/services/studyCorrectionSharing'
import type { Prisma } from '@abc-transitionbascarbone/common/db'
import type { Environment } from '@abc-transitionbascarbone/common/db/enums'
import type { UserSession } from 'next-auth'

export const getCorrectionEmissionFactorVersions = (
  tx: Prisma.TransactionClient,
  studyId: string,
  environment: Environment,
) =>
  Promise.all([
    tx.studyEmissionFactorVersion.findMany({
      where: { studyId },
      select: { source: true, importVersionId: true },
    }),
    tx.environmentDefaultEmissionFactorVersion.findMany({
      where: { environment },
      select: { source: true, importVersionId: true },
    }),
  ])

export const getCorrectionDeliverySession = (
  tx: Prisma.TransactionClient,
  user: UserSession,
  studyId: string,
  courseSessionId: string,
) =>
  tx.courseSession.findFirst({
    where: {
      id: courseSessionId,
      professorOrganizationVersionId: user.organizationVersionId,
      environment: user.environment,
      ...correctionShareSessionDates(),
    },
    select: {
      name: true,
      traineeOrganizations: {
        where: { attendance: { isNot: null } },
        select: {
          organizationVersionId: true,
          organizationVersion: {
            select: {
              userAccounts: {
                where: { environment: user.environment },
                select: { id: true, user: { select: { firstName: true, lastName: true } } },
              },
            },
          },
        },
      },
      correctionDeliveries: {
        where: { sourceStudyId: studyId },
        select: { recipientOrganizationVersionId: true, copiedStudyId: true, transitionPlanSentAt: true },
      },
    },
  })

export const recordCorrectionDelivery = (
  tx: Prisma.TransactionClient,
  sourceStudyId: string,
  courseSessionId: string,
  recipientOrganizationVersionId: string,
  copiedStudyId: string,
  includePlan: boolean,
) => {
  const recipient = { sourceStudyId, courseSessionId, recipientOrganizationVersionId }
  const transitionPlanSentAt = includePlan ? new Date() : null
  return tx.studyCorrectionDelivery.upsert({
    where: { sourceStudyId_courseSessionId_recipientOrganizationVersionId: recipient },
    create: { ...recipient, copiedStudyId, transitionPlanSentAt },
    update: { transitionPlanSentAt },
  })
}
