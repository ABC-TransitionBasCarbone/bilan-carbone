import 'server-only'

import { getAccountById } from '@/db/account'
import { getSituationsByStudySites } from '@/db/situation'
import { getStudyById } from '@/db/study'
import { hasReadAccessOnStudy } from '@/services/permissions/study'
import { accountWithUserToUserSession } from '@/utils/userAccounts'
import { UserStatus } from '@abc-transitionbascarbone/common/db/enums'
import { Locale } from '@abc-transitionbascarbone/common/i18n/config'
import jwt from 'jsonwebtoken'

export const getPdfPreviewData = async (token: string, studyId: string) => {
  let payload: string | jwt.JwtPayload
  try {
    payload = jwt.verify(token, process.env.PDF_JWT_SECRET!, { algorithms: ['HS256'] })
  } catch (error) {
    console.error('getPdfPreviewData: invalid token', { studyId, error })
    return null
  }

  if (
    typeof payload === 'string' ||
    payload.studyId !== studyId ||
    typeof payload.accountId !== 'string' ||
    typeof payload.userId !== 'string' ||
    (typeof payload.organizationVersionId !== 'string' && payload.organizationVersionId !== null)
  ) {
    console.error('getPdfPreviewData: invalid token payload', { studyId })
    return null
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
    return null
  }

  const user = { ...accountWithUserToUserSession(account), environment: account.environment }
  if (!(await hasReadAccessOnStudy(studyId, { user }))) {
    console.error('getPdfPreviewData: user not authorized', { studyId, accountId: account.id })
    return null
  }

  const study = await getStudyById(studyId, account.organizationVersionId)
  if (!study) {
    console.error('getPdfPreviewData: study not found', { studyId, accountId: account.id })
    return null
  }

  const situations = (await getSituationsByStudySites(study.sites.map((site) => site.id))).map(
    ({ studySiteId, situation }) => ({ studySiteId, situation }),
  )
  return { study, environment: account.environment, locale, situations }
}
