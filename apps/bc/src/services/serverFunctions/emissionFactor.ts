'use server'

import { getAccountById } from '@/db/account'
import {
  createEmissionFactorWithParts,
  deleteEmissionFactorAndDependencies,
  findEmissionFactorByImportedId,
  getAllEmissionFactors,
  getAllEmissionFactorsByIds,
  getAllEmissionFactorsLocations,
  getEmissionFactorById,
  getEmissionFactorDetailsById,
  getEmissionFactorImportVersionsBC,
  getEmissionFactorImportVersionsByIds,
  getEmissionFactorImportVersionsClickson,
  getEmissionFactorImportVersionsCUT,
  getManualEmissionFactors,
  setEmissionFactorUnitAsCustom,
  updateEmissionFactor,
  type EmissionFactorList,
} from '@/db/emissionFactors'
import { getOrganizationVersionByOrganizationIdAndEnvironment, getOrgIdByOrgVersionId } from '@/db/organization'
import { getDefaultStudyEmissionFactorVersions } from '@/db/study'
import { getLocale } from '@/i18n/locale'
import { unitsMatrix } from '@/services/importEmissionFactor/historyUnits'
import { FeFilters } from '@/types/filters'
import { ManualEmissionFactorUnitList } from '@/utils/emissionFactors'
import { hasActiveLicence } from '@/utils/organization'
import { flattenSubposts } from '@/utils/post'
import { withServerResponse } from '@/utils/serverResponse'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { EmissionFactorStatus, Environment, Import, Unit } from '@abc-transitionbascarbone/common/db/enums'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import type { IsSuccess } from '@abc-transitionbascarbone/common/utils/serverResponse'
import { auth, dbActualizedAuth } from '../auth'
import { canCreateEmissionFactor } from '../permissions/emissionFactorAccess'
import { canAccessAllCourseEmissionFactorVersions } from '../permissions/emissionFactorVersions'
import { canReadStudy } from '../permissions/study'
import { getStudyParentOrganizationId, getStudyParentOrganizationVersionId } from '../studyAccess'
import { sortAlphabetically } from '../utils'
import { EmissionFactorCommand, UpdateEmissionFactorCommand } from './emissionFactor.command'

export const getFELocations = async () => {
  const session = await auth()
  if (!session || !session.user) {
    return []
  }
  const locale = await getLocale()
  return prismaClient.emissionFactorMetaData.findMany({
    where: {
      language: locale,
      location: { not: null },
      emissionFactor: {
        subPosts: { isEmpty: false },
        OR: [
          { organizationId: session.user.organizationId },
          { AND: [{ versions: { some: { importVersion: { source: { not: Import.CUT } } } } }] },
        ],
      },
    },
    distinct: ['location'],
    select: { location: true },
  })
}
export const getEmissionFactors = async (
  skip: number,
  take: number | 'ALL',
  filters: FeFilters,
  environment: Environment,
  studyId?: string,
) =>
  withServerResponse('getEmissionFactors', async () => {
    const session = await auth()
    if (!session || !session.user) {
      return { emissionFactors: [], count: 0 }
    }

    const locale = await getLocale()
    if (studyId) {
      if (!(await canReadStudy(session.user, studyId))) {
        return { emissionFactors: [], count: 0 }
      }
      const organizationVersionId = await getStudyParentOrganizationVersionId(
        studyId,
        session.user.organizationVersionId,
      )
      const emissionFactorOrganizationId = await getOrgIdByOrgVersionId(organizationVersionId)
      if (!emissionFactorOrganizationId) {
        throw new Error(`Organization not found for study ${studyId}`)
      }
      return getAllEmissionFactors(emissionFactorOrganizationId, skip, take, locale, filters, environment)
    } else {
      const organizationId = await getOrgIdByOrgVersionId(session.user.organizationVersionId)
      return getAllEmissionFactors(organizationId ?? undefined, skip, take, locale, filters, environment)
    }
  })

export type EmissionFactorWithMetaData = IsSuccess<
  AsyncReturnType<typeof getEmissionFactors>
>['emissionFactors'][number]

export const getEmissionFactorsByIds = async (ids: string[], studyId: string) =>
  withServerResponse('getEmissionFactorsByIds', async () => {
    try {
      const locale = await getLocale()

      const session = await auth()

      if (!session || !session.user.organizationVersionId || !(await canReadStudy(session.user, studyId))) {
        return []
      }

      const emissionFactorOrganization = await getStudyParentOrganizationId(studyId, session.user.organizationVersionId)

      const emissionFactors = await getAllEmissionFactorsByIds(ids, emissionFactorOrganization)

      return emissionFactors
        .map((emissionFactor) => ({
          ...emissionFactor,
          metaData:
            emissionFactor.metaData.find((metadata) => metadata.language === locale) ?? emissionFactor.metaData[0],
        }))
        .filter((emissionFactor) => !!emissionFactor.metaData)
        .sort((a, b) => sortAlphabetically(a?.metaData?.title, b?.metaData?.title)) as unknown as EmissionFactorList[]
    } catch (error) {
      console.error('getEmissionFactorsByIds: failed to load emission factors', { studyId, error })
      return []
    }
  })

export const getDetailedEmissionFactor = async (id: string) =>
  withServerResponse('getDetailedEmissionFactor', async () => {
    const [session, emissionFactor] = await Promise.all([auth(), getEmissionFactorDetailsById(id)])

    if (!emissionFactor || !session) {
      return null
    }

    const organizationId = await getOrgIdByOrgVersionId(session.user.organizationVersionId)
    if (!emissionFactor.organizationId || emissionFactor.organizationId !== organizationId) {
      return null
    }

    return emissionFactor
  })

export const getEmissionFactorLocations = async () =>
  withServerResponse('getEmissionFactorLocations', async () => {
    const session = await auth()

    if (!session) {
      return []
    }

    return getAllEmissionFactorsLocations()
  })

export const isFromEmissionFactorOrganization = async (id: string) =>
  withServerResponse('isFromEmissionFactorOrganization', async () => {
    const [session, emissionFactor] = await Promise.all([dbActualizedAuth(), getEmissionFactorById(id)])

    if (!emissionFactor?.organizationId || !session?.user.organizationId) {
      return false
    }

    return emissionFactor.organizationId === session.user.organizationId
  })

export const canEditEmissionFactor = async (id: string) => {
  const session = await dbActualizedAuth()

  if (!session || !(await canCreateEmissionFactor(session.user))) {
    return false
  }

  const ownership = await isFromEmissionFactorOrganization(id)
  return ownership.success && !!ownership.data
}

export const isEmissionFactorFromActiveOrganization = async (id: string) =>
  withServerResponse('isEmissionFactorFromActiveOrganization', async () => {
    const [session, emissionFactor] = await Promise.all([dbActualizedAuth(), getEmissionFactorById(id)])

    if (!emissionFactor || !emissionFactor.organizationId || !session || !session.user) {
      return false
    }
    const organizationVersion = await getOrganizationVersionByOrganizationIdAndEnvironment(
      emissionFactor.organizationId,
      session.user.environment,
    )
    if (!organizationVersion || !hasActiveLicence(organizationVersion)) {
      return false
    }
    return true
  })

export const createEmissionFactorCommand = async ({
  name,
  unit,
  attribute,
  comment,
  parts,
  subPosts,
  ...command
}: EmissionFactorCommand) =>
  withServerResponse('createEmissionFactorCommand', async () => {
    const session = await auth()
    const local = await getLocale()
    if (!session || !session.user) {
      throw new Error(NOT_AUTHORIZED)
    }

    const account = await getAccountById(session.user.accountId)

    if (!account || !account.organizationVersionId) {
      throw new Error(NOT_AUTHORIZED)
    }

    if (!(await canCreateEmissionFactor({ ...account, accountId: account.id }))) {
      throw new Error(NOT_AUTHORIZED)
    }

    await createEmissionFactorWithParts(
      {
        ...command,
        importedFrom: Import.Manual,
        status: EmissionFactorStatus.Valid,
        organization: { connect: { id: account.organizationVersion?.organizationId } },
        unit,
        subPosts: flattenSubposts(subPosts),
        metaData: { create: { language: local, title: name, attribute, comment } },
      },
      parts,
      local,
    )
  })

export const updateEmissionFactorCommand = async (command: UpdateEmissionFactorCommand) =>
  withServerResponse('updateEmissionFactorCommand', async () => {
    const ownership = await isFromEmissionFactorOrganization(command.id)
    if (!ownership.success || !ownership.data) {
      throw new Error(NOT_AUTHORIZED)
    }

    const [session, local] = await Promise.all([dbActualizedAuth(), getLocale()])

    if (!session) {
      throw new Error(NOT_AUTHORIZED)
    }

    if (!(await canCreateEmissionFactor(session.user))) {
      throw new Error(NOT_AUTHORIZED)
    }

    await updateEmissionFactor(session, local, command)
  })

export const deleteEmissionFactor = async (id: string) =>
  withServerResponse('deleteEmissionFactor', async () => {
    const ownership = await isFromEmissionFactorOrganization(id)
    if (!ownership.success || !ownership.data) {
      throw new Error(NOT_AUTHORIZED)
    }

    const session = await dbActualizedAuth()
    if (!session) {
      throw new Error(NOT_AUTHORIZED)
    }

    if (!(await canCreateEmissionFactor(session.user))) {
      throw new Error(NOT_AUTHORIZED)
    }

    await deleteEmissionFactorAndDependencies(id)
  })

export const getEmissionFactorByImportedId = async (id: string) =>
  withServerResponse('getEmissionFactorByImportedId', async () => findEmissionFactorByImportedId(id))

export const fixUnits = async () => {
  const units = Object.values(Unit).filter((unit) => !ManualEmissionFactorUnitList.includes(unit))
  const emissionFactors = await getManualEmissionFactors(units)
  await Promise.all(
    emissionFactors.map((emissionFactor) => {
      const entry = Object.entries(unitsMatrix).find((entry) => entry[1] === emissionFactor.unit)
      return setEmissionFactorUnitAsCustom(emissionFactor.id, entry ? entry[0] : '')
    }),
  )
}

export const getEmissionFactorImportVersions = async (withArchived: boolean = false) =>
  withServerResponse('getEmissionFactorImportVersions', async () => {
    const session = await auth()
    if (!session || !session.user) {
      throw new Error(NOT_AUTHORIZED)
    }

    switch (session.user.environment) {
      case Environment.COURSE_BC:
      case Environment.COURSE_TILT: {
        if (
          await canAccessAllCourseEmissionFactorVersions(
            session.user.organizationVersionId,
            session.user.environment,
            session.user.role,
          )
        ) {
          return getEmissionFactorImportVersionsBC(withArchived)
        }
        const versions = await getDefaultStudyEmissionFactorVersions(session.user.environment, true)
        return getEmissionFactorImportVersionsByIds(versions.map(({ importVersionId }) => importVersionId))
      }
      case Environment.CUT:
        return getEmissionFactorImportVersionsCUT()
      case Environment.CLICKSON:
        return getEmissionFactorImportVersionsClickson()
      case Environment.BC:
      default:
        return getEmissionFactorImportVersionsBC(withArchived)
    }
  })
