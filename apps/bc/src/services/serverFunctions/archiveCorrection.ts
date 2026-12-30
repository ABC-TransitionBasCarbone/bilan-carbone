'use server'

import { getProfessorCorrectionClient } from '@/db/organizationVersions'
import { getStudyForNavbar, updateStudy } from '@/db/study'
import { canArchiveCorrectionStudy } from '@/services/permissions/study.utils'
import { withServerResponse } from '@/utils/serverResponse'
import { getAccountRoleOnStudy } from '@/utils/study'
import { accountWithUserToUserSession } from '@/utils/userAccounts'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { isCourseEnvironment } from '@abc-transitionbascarbone/common/utils/environments'
import z from 'zod'
import { getAuthenticatedAccountWithOrga } from '../auth'

export const getCorrectionOrganizationId = async () =>
  withServerResponse('getCorrectionOrganizationId', async () => {
    const account = await getAuthenticatedAccountWithOrga()
    if (!isCourseEnvironment(account.environment) || !account.organizationVersion.professorCourseSessions.length) {
      return null
    }
    const client = await getProfessorCorrectionClient(account.organizationVersionId, account.environment)
    return client?.id ?? null
  })

export const setCorrectionArchived = async (input: { studyId: string; archived: boolean }) =>
  withServerResponse('setCorrectionArchived', async () => {
    const { studyId, archived } = z.object({ studyId: z.uuid(), archived: z.boolean() }).parse(input)
    const account = await getAuthenticatedAccountWithOrga()
    const user = accountWithUserToUserSession(account)
    const [study, client] = await Promise.all([
      getStudyForNavbar(studyId),
      getProfessorCorrectionClient(account.organizationVersionId, account.environment),
    ])
    if (!study || !canArchiveCorrectionStudy(user, study, client?.id ?? null, getAccountRoleOnStudy(user, study))) {
      console.error('setCorrectionArchived: study not authorized', { studyId, accountId: account.id })
      throw new Error(NOT_AUTHORIZED)
    }
    await updateStudy(studyId, { archived })
  })
