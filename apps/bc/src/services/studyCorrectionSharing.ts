import type { Import } from '@abc-transitionbascarbone/common/db/enums'
import { DAY, TIME_IN_MS } from '@abc-transitionbascarbone/common/utils'

type EmissionFactorVersion = { source: Import; importVersionId: string }

export const areCorrectionEmissionFactorVersionsCompatible = (
  studyVersions: EmissionFactorVersion[],
  defaultVersions: EmissionFactorVersion[],
) => {
  const defaultsBySource = new Map(defaultVersions.map(({ source, importVersionId }) => [source, importVersionId]))
  return (
    studyVersions.length > 0 &&
    studyVersions.every(({ source, importVersionId }) => defaultsBySource.get(source) === importVersionId)
  )
}

export interface CorrectionRecipient {
  id: string
  organizationVersionId: string
  firstName: string
  lastName: string
  status: 'notSent' | 'withoutPlan' | 'withPlan'
}

export const getCorrectionTargets = (recipients: CorrectionRecipient[], includePlan: boolean) =>
  recipients.filter(({ status }) => status === 'notSent' || (includePlan && status === 'withoutPlan'))

export const getCorrectionTargetSnapshot = (recipients: CorrectionRecipient[]) =>
  JSON.stringify(
    recipients
      .map(({ id, organizationVersionId, firstName, lastName, status }) =>
        JSON.stringify([id, organizationVersionId, firstName, lastName, status]),
      )
      .sort(),
  )

export const getSessionEndingToday = <T extends { endDate: Date }>(sessions: T[]) => {
  const today = new Date()
  return sessions.find(
    ({ endDate }) =>
      endDate.getUTCFullYear() === today.getFullYear() &&
      endDate.getUTCMonth() === today.getMonth() &&
      endDate.getUTCDate() === today.getDate(),
  )
}

export const correctionShareSessionDates = () => {
  const now = new Date()
  return {
    startDate: { lte: now },
    endDate: { gt: new Date(now.getTime() - 14 * DAY * TIME_IN_MS) },
  }
}
export const isCorrectionShareSessionEligible = (session: { startDate: Date; endDate: Date }) => {
  const { startDate, endDate } = correctionShareSessionDates()
  return session.startDate <= startDate.lte && session.endDate > endDate.gt
}
