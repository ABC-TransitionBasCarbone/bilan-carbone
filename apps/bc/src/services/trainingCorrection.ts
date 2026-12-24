import { FullStudy, getStudyById, getStudyTemplates } from '@/db/study'
import { Prisma, type Site } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { DuplicableStudy, Environment, Import, StudyRole } from '@abc-transitionbascarbone/common/db/enums'
import { DAY, TIME_IN_MS } from '@abc-transitionbascarbone/common/utils'
import {
  getEnvironmentHandlingGenericEnvs,
  isCourseEnvironment,
} from '@abc-transitionbascarbone/common/utils/environments'
import { normalizeString } from '@abc-transitionbascarbone/common/utils/parsing'
import { isDeepStrictEqual } from 'node:util'
import { v4 as uuidv4 } from 'uuid'
import { duplicateTrainingStudy, duplicateTrainingTransitionPlan } from './studyDuplication'

type MatchableSite = Pick<Site, 'id' | 'name'> & Partial<Pick<Site, 'ca' | 'etp'>>

const normalizeCorrectionSiteName = (name: string, forTrainee: boolean) => {
  const normalizedName = normalizeString(name)
  return forTrainee ? normalizedName.replace(/[^\p{L}\p{N}]+/gu, ' ').trim() : normalizedName
}

const prepareCorrectionSites = (sources: Site[], existingSites: MatchableSite[], forTrainee = false) => {
  const siteIds = new Map<string, string>()
  const taken = new Set<string>()
  const copiedSites = sources.flatMap((source) => {
    const name = normalizeCorrectionSiteName(source.name, forTrainee)
    const matches = existingSites.filter(
      (site) =>
        (!forTrainee || (name && site.ca === source.ca && site.etp === source.etp)) &&
        normalizeCorrectionSiteName(site.name, forTrainee) === name,
    )
    if (matches.length === 1 && !taken.has(matches[0].id)) {
      siteIds.set(source.id, matches[0].id)
      taken.add(matches[0].id)
      return []
    }

    const copyId = uuidv4()
    siteIds.set(source.id, copyId)
    const { id, organizationId, oldBCId, createdAt, updatedAt, ...data } = source
    return [{ ...data, id: copyId, name: forTrainee ? `${source.name} [CORRECTION]` : source.name }]
  })
  return { siteIds, copiedSites }
}

const prepareProfessorCorrectionSites = async (
  sourceSites: Site[],
  targetOrganizationId: string,
  professorAccountId: string,
  tx: Prisma.TransactionClient,
) => {
  const sourceNames = new Set(sourceSites.map((site) => normalizeString(site.name)))
  const existingSites = (
    await tx.site.findMany({
      where: { organizationId: targetOrganizationId },
      select: { id: true, name: true },
    })
  ).filter((site) => sourceNames.has(normalizeString(site.name)))
  if (
    sourceNames.size !== sourceSites.length ||
    new Set(existingSites.map((site) => normalizeString(site.name))).size !== existingSites.length
  ) {
    console.error('prepareProfessorCorrectionSites: ambiguous site names', {
      targetOrganizationId,
      professorAccountId,
      sourceSiteIds: sourceSites.map(({ id }) => id),
    })
    throw new Error('Ambiguous correction site names')
  }
  return prepareCorrectionSites(sourceSites, existingSites)
}

const correctionFactorFields = {
  omit: { createdAt: true, updatedAt: true, oldBCId: true, importedId: true },
  include: {
    metaData: { omit: { emissionFactorId: true, createdAt: true, updatedAt: true } },
    emissionFactorParts: {
      omit: { id: true, emissionFactorId: true, createdAt: true, updatedAt: true, oldBCId: true },
      include: {
        metaData: { omit: { emissionFactorPartId: true, createdAt: true, updatedAt: true } },
      },
    },
  },
} as const satisfies Prisma.EmissionFactorDefaultArgs

type CorrectionFactor = Prisma.EmissionFactorGetPayload<typeof correctionFactorFields>

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const factorData = ({ id, organizationId, ...data }: CorrectionFactor) => data

const translationsByLanguage = <T extends { language: string }>(translations: T[]) =>
  Object.fromEntries(translations.map((translation) => [translation.language, translation]))

const sameFactorContent = (left: CorrectionFactor, right: CorrectionFactor) => {
  const { subPosts, metaData, emissionFactorParts, ...fields } = factorData(left)
  const {
    subPosts: rightSubPosts,
    metaData: rightMetaData,
    emissionFactorParts: rightParts,
    ...rightFields
  } = factorData(right)
  if (
    !isDeepStrictEqual(fields, rightFields) ||
    !isDeepStrictEqual([...subPosts].sort(), [...rightSubPosts].sort()) ||
    !isDeepStrictEqual(translationsByLanguage(metaData), translationsByLanguage(rightMetaData)) ||
    emissionFactorParts.length !== rightParts.length
  ) {
    return false
  }

  const unmatchedParts = rightParts.map(({ metaData, ...part }) => ({
    ...part,
    metaData: translationsByLanguage(metaData),
  }))
  return emissionFactorParts.every(({ metaData, ...part }) => {
    const data = { ...part, metaData: translationsByLanguage(metaData) }
    const index = unmatchedParts.findIndex((candidate) => isDeepStrictEqual(data, candidate))
    if (index === -1) {
      return false
    }
    unmatchedParts.splice(index, 1)
    return true
  })
}

const copyCorrectionManualEmissionFactors = async (
  studies: FullStudy[],
  organizationId: string,
  transaction: Prisma.TransactionClient,
) => {
  const ids = [
    ...new Set(
      studies.flatMap(({ emissionSources }) =>
        emissionSources.flatMap(({ emissionFactor }) =>
          emissionFactor?.importedFrom === Import.Manual ? [emissionFactor.id] : [],
        ),
      ),
    ),
  ]
  const copies = new Map<string, string>()
  if (ids.length === 0) {
    return copies
  }

  const factors = await transaction.emissionFactor.findMany({
    where: { importedFrom: Import.Manual, OR: [{ id: { in: ids } }, { organizationId }] },
    orderBy: { id: 'asc' },
    ...correctionFactorFields,
  })
  const factorsById = new Map(factors.map((factor) => [factor.id, factor]))
  const candidates = factors.filter((factor) => factor.organizationId === organizationId)
  for (const id of ids) {
    const source = factorsById.get(id)
    if (!source) {
      throw new Error(
        `Missing manual emission factor ${id} while copying corrections for organization ${organizationId}`,
      )
    }
    if (source.organizationId === organizationId) {
      continue
    }
    const existing = candidates.find((candidate) => sameFactorContent(source, candidate))
    if (existing) {
      copies.set(id, existing.id)
      continue
    }
    const { metaData, emissionFactorParts, ...factor } = factorData(source)
    const copy = await transaction.emissionFactor.create({
      data: {
        ...factor,
        organizationId,
        metaData: { create: metaData },
        emissionFactorParts: {
          create: emissionFactorParts.map(({ metaData, ...part }) => ({ ...part, metaData: { create: metaData } })),
        },
      },
      select: { id: true },
    })
    copies.set(id, copy.id)
    candidates.push({ ...source, id: copy.id, organizationId })
  }
  return copies
}

export const copyProfessorCorrections = async (
  tx: Prisma.TransactionClient,
  studies: FullStudy[],
  target: { organizationVersionId: string; organizationId: string },
  professor: { accountId: string; organizationId: string; environment: Environment },
) => {
  const sourceSiteIds = [...new Set(studies.flatMap((study) => study.sites.map(({ site }) => site.id)))]
  const sourceSites = await tx.site.findMany({ where: { id: { in: sourceSiteIds } } })
  if (sourceSites.length !== sourceSiteIds.length) {
    throw new Error(`Missing sites for correction templates ${studies.map(({ id }) => id).join(', ')}`)
  }
  const { siteIds, copiedSites } = await prepareProfessorCorrectionSites(
    sourceSites,
    target.organizationId,
    professor.accountId,
    tx,
  )
  if (copiedSites.length > 0) {
    await tx.site.createMany({
      data: copiedSites.map((site) => ({ ...site, organizationId: target.organizationId })),
    })
  }
  const emissionFactorIds = await copyCorrectionManualEmissionFactors(studies, professor.organizationId, tx)
  const situations = await tx.situation.findMany({
    where: { studySiteId: { in: studies.flatMap(({ sites }) => sites.map(({ id }) => id)) } },
  })
  const copies = []
  for (const study of studies) {
    const copy = await duplicateTrainingStudy(
      study,
      [{ id: professor.accountId, environment: professor.environment }],
      StudyRole.Validator,
      tx,
      undefined,
      { organizationVersionId: target.organizationVersionId, siteIds, emissionFactorIds },
    )
    const copiedStudySites = await tx.studySite.findMany({
      where: { studyId: copy.id },
      select: { id: true, siteId: true },
    })
    for (const sourceSite of study.sites) {
      const copiedSiteId = siteIds.get(sourceSite.site.id)
      const copiedStudySite = copiedStudySites.find(({ siteId }) => siteId === copiedSiteId)
      if (!copiedStudySite) {
        throw new Error(`Missing copied study site ${sourceSite.id} for correction ${copy.id}`)
      }
      await tx.studySite.update({
        where: { id: copiedStudySite.id },
        data: {
          etp: sourceSite.etp,
          ca: sourceSite.ca,
          volunteerNumber: sourceSite.volunteerNumber,
          beneficiaryNumber: sourceSite.beneficiaryNumber,
          numberOfSessions: sourceSite.numberOfSessions,
          numberOfTickets: sourceSite.numberOfTickets,
          numberOfOpenDays: sourceSite.numberOfOpenDays,
          distanceToParis: sourceSite.distanceToParis,
          superficy: sourceSite.superficy,
          studentNumber: sourceSite.studentNumber,
          country: sourceSite.country,
          cncVersionId: sourceSite.cncVersion?.id ?? null,
          openingHours: {
            createMany: {
              data: sourceSite.openingHours.map(({ isHoliday, day, openHour, closeHour }) => ({
                isHoliday,
                day,
                openHour,
                closeHour,
              })),
            },
          },
        },
      })
      const situation = situations.find(({ studySiteId }) => studySiteId === sourceSite.id)
      if (situation) {
        await tx.situation.create({
          data: {
            studySiteId: copiedStudySite.id,
            situation: situation.situation === null ? Prisma.JsonNull : situation.situation,
            listLayoutSituations:
              situation.listLayoutSituations === null ? Prisma.JsonNull : situation.listLayoutSituations,
            publicodesVersion: situation.publicodesVersion,
            modelVersion: situation.modelVersion,
          },
        })
      }
    }
    copies.push(copy)
  }
  return copies
}

export const ensureProfessorCorrectionClient = async (
  professorOrganizationVersionId: string,
  environment: Environment,
  transaction: Prisma.TransactionClient,
) => {
  if (!isCourseEnvironment(environment)) {
    console.error(`Cannot create professor corrections outside training environments: ${environment}`)
    return
  }
  const existingClient = await transaction.organizationVersion.findFirst({
    where: { parentId: professorOrganizationVersionId, environment },
    select: { id: true, organizationId: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  })
  const sourceEnvironment = getEnvironmentHandlingGenericEnvs(environment)
  const templates = await getStudyTemplates(DuplicableStudy.TrainingCorrectionExercise, sourceEnvironment, transaction)
  if (templates.length === 0) {
    console.error(`No TrainingCorrectionExercise template configured for ${sourceEnvironment}`)
    return
  }
  const existingCopies = existingClient
    ? await transaction.study.findMany({
        where: {
          organizationVersionId: existingClient.id,
          sourceTemplateStudyId: { in: templates.map(({ studyId }) => studyId) },
        },
        select: { sourceTemplateStudyId: true },
      })
    : []
  const copiedTemplateIds = new Set(existingCopies.map(({ sourceTemplateStudyId }) => sourceTemplateStudyId))
  const missingTemplates = templates.filter(({ studyId }) => !copiedTemplateIds.has(studyId))
  if (existingClient && missingTemplates.length === 0) {
    return { id: existingClient.id }
  }
  const account = await transaction.account.findFirst({
    where: { organizationVersionId: professorOrganizationVersionId, environment },
    select: { id: true, organizationVersion: { select: { organizationId: true } } },
    orderBy: { createdAt: 'asc' },
  })
  if (!account?.organizationVersion) {
    console.error(`Professor account not found for organization ${professorOrganizationVersionId} in ${environment}`)
    return
  }
  const studies: FullStudy[] = []
  for (const template of missingTemplates) {
    const study = await getStudyById(template.studyId, null, transaction)
    if (!study || study.organizationVersion.environment !== sourceEnvironment) {
      console.error(`Invalid TrainingCorrectionExercise study ${template.studyId} for ${sourceEnvironment}`)
      return
    }
    studies.push(study)
  }
  const client =
    existingClient ??
    (await transaction.organizationVersion.create({
      data: {
        environment,
        parent: { connect: { id: professorOrganizationVersionId } },
        organization: {
          create: {
            name: 'Etudes corrigées',
          },
        },
      },
      select: { id: true, organizationId: true },
    }))
  await copyProfessorCorrections(
    transaction,
    studies,
    { organizationVersionId: client.id, organizationId: client.organizationId },
    { accountId: account.id, organizationId: account.organizationVersion.organizationId, environment },
  )
  return { id: client.id }
}

export const copyStudyCorrection = async (
  tx: Prisma.TransactionClient,
  source: FullStudy,
  sessionName: string,
  trainer: { accountId: string; environment: Environment },
  organizationVersionId: string,
  accountIds: string[],
  includePlan: boolean,
) => {
  const { organization } = await tx.organizationVersion.findUniqueOrThrow({
    where: { id: organizationVersionId },
    select: {
      organization: { select: { id: true, sites: { select: { id: true, name: true, ca: true, etp: true } } } },
    },
  })
  const sourceSites = await tx.site.findMany({
    where: { id: { in: source.sites.map(({ site }) => site.id) } },
  })
  const sitesById = new Map(sourceSites.map((site) => [site.id, site]))
  const sites = source.sites.map(({ site, ca, etp }) => {
    const sourceSite = sitesById.get(site.id)
    if (!sourceSite) {
      throw new Error(`Missing site ${site.id} in study ${source.id}`)
    }
    return { ...sourceSite, ca, etp }
  })
  const { siteIds, copiedSites } = prepareCorrectionSites(sites, organization.sites, true)
  if (copiedSites.length > 0) {
    await tx.site.createMany({ data: copiedSites.map((site) => ({ ...site, organizationId: organization.id })) })
  }
  const emissionFactorIds = await copyCorrectionManualEmissionFactors([source], organization.id, tx)

  return duplicateTrainingStudy(
    source,
    accountIds.map((id) => ({ id, environment: trainer.environment })),
    StudyRole.Reader,
    tx,
    undefined,
    {
      organizationVersionId,
      siteIds,
      emissionFactorIds,
      correction: { name: source.name, creatorId: trainer.accountId, includePlan },
    },
  )
}

export const addPlanToStudyCorrection = async (
  tx: Prisma.TransactionClient,
  source: FullStudy,
  copiedStudyId: string,
  organizationVersionId: string,
) => {
  const copy = await getStudyById(copiedStudyId, organizationVersionId, tx)
  if (!copy || copy.organizationVersionId !== organizationVersionId) {
    throw new Error(`Missing copied correction ${copiedStudyId} for organization ${organizationVersionId}`)
  }
  await duplicateTrainingTransitionPlan(source, copy, tx, 'correction')
}

export const ensureCourseProfessorCorrections = async () => {
  const twoWeeksAgo = new Date(Date.now() - 14 * DAY * TIME_IN_MS)
  const professors = await prismaClient.organizationVersion.findMany({
    where: {
      environment: { in: [Environment.COURSE_BC, Environment.COURSE_TILT] },
      professorCourseSessions: { some: { endDate: { gt: twoWeeksAgo } } },
    },
    select: { id: true, environment: true },
  })
  for (const professor of professors) {
    try {
      await prismaClient.$transaction(
        (transaction) => ensureProfessorCorrectionClient(professor.id, professor.environment, transaction),
        { isolationLevel: 'Serializable', timeout: 60_000 },
      )
    } catch (error) {
      console.error('Error creating correction studies for professor:', {
        professorOrganizationVersionId: professor.id,
        environment: professor.environment,
        error,
      })
    }
  }
}
