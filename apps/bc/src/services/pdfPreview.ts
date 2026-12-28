import 'server-only'

import { getAccountById } from '@/db/account'
import { getSituationsByStudySites } from '@/db/situation'
import { getStudyById } from '@/db/study'
import { NOT_FOUND } from '@/services/permissions/check'
import { hasReadAccessOnStudy } from '@/services/permissions/study'
import { withServerResponse } from '@/utils/serverResponse'
import { accountWithUserToUserSession } from '@/utils/userAccounts'
import { UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import { Locale } from '@abc-transitionbascarbone/common/i18n/config'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import jwt from 'jsonwebtoken'

export const getPdfPreviewData = async (token: string, studyId: string) =>
  withServerResponse('getPdfPreviewData', async () => {
    let payload: string | jwt.JwtPayload
    try {
      payload = jwt.verify(token, process.env.PDF_JWT_SECRET!, { algorithms: ['HS256'] })
    } catch (error) {
      console.error('getPdfPreviewData: invalid token', { studyId, error })
      throw new Error(NOT_AUTHORIZED)
    }

    if (
      typeof payload === 'string' ||
      payload.studyId !== studyId ||
      typeof payload.accountId !== 'string' ||
      typeof payload.userId !== 'string' ||
      (typeof payload.organizationVersionId !== 'string' && payload.organizationVersionId !== null)
    ) {
      console.error('getPdfPreviewData: invalid token payload', { studyId })
      throw new Error(NOT_AUTHORIZED)
    }

    const locale = Object.values(Locale).find((value) => value === payload.locale)
    const account = await getAccountById(payload.accountId)
    if (
      !locale ||
      !account ||
      account.status !== UserStatus.ACTIVE ||
      account.userId !== payload.userId ||
      account.organizationVersionId !== payload.organizationVersionId
    ) {
      console.error('getPdfPreviewData: invalid account or locale', { studyId, accountId: payload.accountId })
      throw new Error(NOT_AUTHORIZED)
    }

    const user = { ...accountWithUserToUserSession(account), environment: account.environment }
    if (!(await hasReadAccessOnStudy(studyId, { user }))) {
      console.error('getPdfPreviewData: user not authorized', { studyId, accountId: account.id })
      throw new Error(NOT_AUTHORIZED)
    }

    const study = await getStudyById(studyId, account.organizationVersionId)
    if (!study) {
      console.error('getPdfPreviewData: study not found', { studyId, accountId: account.id })
      throw new Error(NOT_FOUND)
    }

    const situations = (await getSituationsByStudySites(study.sites.map((site) => site.id))).map(
      ({ studySiteId, situation }) => ({ studySiteId, situation }),
    )
    return { study, environment: account.environment, locale, situations }
  })
