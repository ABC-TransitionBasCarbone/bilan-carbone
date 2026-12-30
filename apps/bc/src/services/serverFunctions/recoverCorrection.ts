'use server'

import { getProfessorCorrectionClient } from '@/db/organizationVersions'
import { getStudyById, getStudyForNavbar, getStudyTemplates } from '@/db/study'
import { canArchiveCorrectionStudy } from '@/services/permissions/study.utils'
import { copyProfessorCorrections } from '@/services/trainingCorrection'
import { withServerResponse } from '@/utils/serverResponse'
import { getAccountRoleOnStudy } from '@/utils/study'
import { accountWithUserToUserSession } from '@/utils/userAccounts'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { DuplicableStudy } from '@abc-transitionbascarbone/common/db/enums'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { getEnvironmentHandlingGenericEnvs } from '@abc-transitionbascarbone/common/utils/environments'
import z from 'zod'
import { getAuthenticatedAccountWithOrga } from '../auth'

export const recoverCorrection = async (input: string) =>
  withServerResponse('recoverCorrection', async () => {
    const studyId = z.uuid().parse(input)
    const account = await getAuthenticatedAccountWithOrga()
    const user = accountWithUserToUserSession(account)
    return prismaClient.$transaction(
      async (tx) => {
        const [study, client] = await Promise.all([
          getStudyForNavbar(studyId, tx),
          getProfessorCorrectionClient(account.organizationVersionId, account.environment, tx),
        ])
        if (!study || !canArchiveCorrectionStudy(user, study, client?.id ?? null, getAccountRoleOnStudy(user, study))) {
          console.error('recoverCorrection: study not authorized', { studyId, accountId: account.id })
          throw new Error(NOT_AUTHORIZED)
        }
        const currentStudy = await getStudyById(studyId, account.organizationVersionId, tx)
        if (!currentStudy?.sourceTemplateStudyId) {
          throw new Error(`Study ${studyId} is not a correction copy`)
        }
        const environment = getEnvironmentHandlingGenericEnvs(account.environment)
        const templates = await getStudyTemplates(DuplicableStudy.TrainingCorrectionExercise, environment, tx)
        if (!templates.some(({ studyId }) => studyId === currentStudy.sourceTemplateStudyId)) {
          throw new Error(`Correction template ${currentStudy.sourceTemplateStudyId} is no longer available`)
        }
        const source = await getStudyById(currentStudy.sourceTemplateStudyId, null, tx)
        if (!source || source.organizationVersion.environment !== environment) {
          throw new Error(`Invalid correction template ${currentStudy.sourceTemplateStudyId}`)
        }
        const [copy] = await copyProfessorCorrections(
          tx,
          [source],
          {
            organizationVersionId: currentStudy.organizationVersionId,
            organizationId: currentStudy.organizationVersion.organization.id,
          },
          {
            accountId: account.id,
            organizationId: account.organizationVersion.organizationId,
            environment: account.environment,
          },
        )
        return { id: copy.id }
      },
      { isolationLevel: 'Serializable', timeout: 60_000 },
    )
  })
