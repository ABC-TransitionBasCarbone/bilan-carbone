import { StudyContributorDeleteParams } from '@/components/study/rights/StudyContributorsTable'
import { getSourcesForEnv } from '@/services/importEmissionFactor/import'
import { hasAccessToCreateStudyWithEmissionFactorVersions } from '@/services/permissions/environment'
import { filterAllowedStudies } from '@/services/permissions/study'
import { subPostsByPost } from '@/services/posts'
import { ChangeStudyCinemaCommand } from '@/services/serverFunctions/study.command'
import { mapCncToStudySite } from '@/utils/cnc'
import { hasActiveLicence, isAdminOnOrga } from '@/utils/organization'
import { getAllowedLevels, getUserRoleOnPublicStudy, hasSufficientLevel, StudyWithRoleFields } from '@/utils/study'
import { isAdmin } from '@/utils/user'
import type {
  Cnc,
  DuplicableStudy,
  Level,
  OpeningHours,
  Prisma,
  StudyTag,
  StudyTagFamily,
  SubPost,
} from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import {
  CommentStatus,
  ControlMode,
  Environment,
  Export,
  Import,
  StudyRole,
} from '@abc-transitionbascarbone/common/db/enums'
import { Post } from '@abc-transitionbascarbone/common/utils/charts'
import { getEnvVar } from '@abc-transitionbascarbone/common/utils/environment'
import { isCourseEnvironment } from '@abc-transitionbascarbone/common/utils/environments'
import { UserSession } from 'next-auth'
import { cache } from 'react'
import { getAccountOrganizationVersions } from './account'
import { AccountWithUserSelect } from './account.select'
import { OrganizationVersionCourseAccessSelect } from './organization.select'
import { getOrganizationVersionsByIds } from './organizationVersions'
import { StudyCourseAccessSelect } from './study.select'

export type StudyTagFamilyWithTags = Omit<StudyTagFamily, 'createdAt' | 'updatedAt'> & {
  tags: Omit<StudyTag, 'familyId' | 'createdAt' | 'updatedAt'>[]
}

export const createStudy = async (
  data: Prisma.StudyCreateInput,
  environment: Environment,
  shouldCreateFEVersions = true,
  tx?: Prisma.TransactionClient,
  selectedEmissionFactorVersions?: { source: Import; importVersionId: string }[],
  inheritedVersions?: { source: Import; importVersionId: string }[],
) => {
  const client = tx ?? prismaClient
  const dbStudy = await client.study.create({
    data,
    select: {
      id: true,
      exports: { select: { types: true } },
      sites: { select: { id: true, country: true, volunteerNumber: true, etp: true, beneficiaryNumber: true } },
      simplified: true,
    },
  })

  if (hasAccessToCreateStudyWithEmissionFactorVersions(environment) || shouldCreateFEVersions) {
    let studyEmissionFactorVersions: Prisma.StudyEmissionFactorVersionCreateManyInput[] =
      selectedEmissionFactorVersions?.map(({ source, importVersionId }) => ({
        studyId: dbStudy.id,
        source,
        importVersionId,
      })) ?? []
    if (!selectedEmissionFactorVersions && environment === Environment.CUT) {
      studyEmissionFactorVersions = (await getSourceCutImportVersionIds()).map((importVersion) => ({
        studyId: dbStudy.id,
        source: importVersion.source,
        importVersionId: importVersion.id,
      }))
    } else if (!selectedEmissionFactorVersions && environment === Environment.CLICKSON) {
      studyEmissionFactorVersions = (await getSourceEnvironmentImportVersionIds(Environment.CLICKSON)).map(
        (importVersion) => ({
          studyId: dbStudy.id,
          source: importVersion.source,
          importVersionId: importVersion.id,
        }),
      )
    } else if (!selectedEmissionFactorVersions) {
      const hasGHGP = dbStudy.exports?.types.includes(Export.GHGP)
      const sources = Object.values(Import).filter(
        (source) => source !== Import.Manual && source !== Import.CUT && (source !== Import.AIB || hasGHGP),
      )

      const latestVersions = await getSourcesLatestImportVersionId(sources)
      if (latestVersions) {
        studyEmissionFactorVersions = latestVersions.map((latestImportVersion) => ({
          studyId: dbStudy.id,
          source: latestImportVersion.source,
          importVersionId: latestImportVersion.id,
        }))
      }
    }
    if (inheritedVersions) {
      const inheritedSources = new Set(inheritedVersions.map(({ source }) => source))
      studyEmissionFactorVersions = [
        ...inheritedVersions.map(({ source, importVersionId }) => ({ studyId: dbStudy.id, source, importVersionId })),
        ...studyEmissionFactorVersions.filter(({ source }) => !inheritedSources.has(source)),
      ]
    }
    await client.studyEmissionFactorVersion.createMany({ data: studyEmissionFactorVersions })
  }
  return dbStudy
}

const fullStudyInclude = {
  createdBy: StudyCourseAccessSelect.createdBy,
  receivedCorrectionDelivery: StudyCourseAccessSelect.receivedCorrectionDelivery,
  emissionSources: {
    select: {
      id: true,
      createdAt: true,
      subPost: true,
      name: true,
      caracterisation: true,
      constructionYear: true,
      value: true,
      reliability: true,
      technicalRepresentativeness: true,
      geographicRepresentativeness: true,
      temporalRepresentativeness: true,
      completeness: true,
      feReliability: true,
      feTechnicalRepresentativeness: true,
      feGeographicRepresentativeness: true,
      feTemporalRepresentativeness: true,
      feCompleteness: true,
      source: true,
      type: true,
      comment: true,
      feComment: true,
      validated: true,
      depreciationPeriod: true,
      hectare: true,
      duration: true,
      updatedAt: true,
      studySite: {
        select: {
          id: true,
          site: {
            select: { name: true, id: true, postalCode: true, city: true, establishmentYear: true },
          },
        },
      },
      emissionFactorId: true,
      emissionFactor: {
        select: {
          id: true,
          totalCo2: true,
          unit: true,
          customUnit: true,
          isMonetary: true,
          reliability: true,
          technicalRepresentativeness: true,
          geographicRepresentativeness: true,
          temporalRepresentativeness: true,
          completeness: true,
          importedFrom: true,
          importedId: true,
          base: true,
          location: true,
          emissionFactorParts: {
            select: {
              type: true,
            },
          },
          metaData: {
            select: {
              language: true,
              title: true,
              attribute: true,
              frontiere: true,
              location: true,
              comment: true,
              tag: true,
            },
          },
          versions: {
            select: {
              importVersionId: true,
              importVersion: { select: { id: true, name: true, source: true, archived: true } },
            },
          },
        },
      },
      lastEditor: {
        select: AccountWithUserSelect,
      },
      emissionSourceTags: {
        select: {
          tag: {
            select: {
              id: true,
              name: true,
              color: true,
              familyId: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
      },
    },
    orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
  },
  contributors: {
    select: {
      accountId: true,
      account: {
        select: {
          id: true,
          organizationVersion: { select: { id: true, activatedLicence: true } },
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      },
      subPost: true,
    },
    orderBy: { account: { user: { email: 'asc' } } },
  },
  allowedUsers: {
    select: {
      accountId: true,
      createdAt: true,
      account: {
        select: {
          id: true,
          organizationVersionId: true,
          organizationVersion: { select: { id: true, activatedLicence: true } },
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              level: true,
            },
          },
        },
      },
      role: true,
    },
    orderBy: { account: { user: { email: 'asc' } } },
  },
  sites: {
    select: {
      id: true,
      sourceStudySiteId: true,
      etp: true,
      ca: true,
      openingHours: true,
      numberOfOpenDays: true,
      numberOfSessions: true,
      numberOfTickets: true,
      distanceToParis: true,
      volunteerNumber: true,
      beneficiaryNumber: true,
      superficy: true,
      studentNumber: true,
      country: true,
      site: {
        select: {
          id: true,
          name: true,
          postalCode: true,
          city: true,
          address: true,
          establishmentYear: true,
          etp: true,
          studentNumber: true,
          superficy: true,
          country: true,
          cnc: {
            select: {
              id: true,
              numberOfProgrammedFilms: true,
              ecrans: true,
              fauteuils: true,
            },
          },
        },
      },
      cncVersion: {
        select: {
          id: true,
          year: true,
        },
      },
    },
  },
  emissionFactorVersions: {
    select: {
      id: true,
      importVersionId: true,
      source: true,
      importVersion: {
        select: {
          name: true,
          source: true,
          id: true,
        },
      },
    },
  },
  exports: { select: { types: true, control: true } },
  organizationVersion: {
    select: {
      ...OrganizationVersionCourseAccessSelect,
      id: true,
      isCR: true,
      parentId: true,
      parent: {
        select: { ...OrganizationVersionCourseAccessSelect, id: true, activatedLicence: true },
      },
      environment: true,
      activatedLicence: true,
      organization: {
        select: {
          id: true,
          name: true,
          wordpressId: true,
          siret: true,
        },
      },
    },
  },
  tagFamilies: {
    select: {
      id: true,
      name: true,
      studyId: true,
      createdAt: true,
      updatedAt: true,
      tags: {
        select: {
          id: true,
          familyId: true,
          name: true,
          color: true,
          sourceStudyTagId: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
    orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
  },
} satisfies Prisma.StudyInclude

type AllowedUserWithLevel = { account: { user: { level: Level | null }; organizationVersionId: string | null } }

type NormalizedAllowedUser<T extends AllowedUserWithLevel> = Omit<T, 'account'> & {
  account: T['account'] & {
    readerOnly: boolean
  }
}

const normalizeAllowedUsers = async <T extends AllowedUserWithLevel>(
  allowedUsers: T[],
  studyLevel: Level,
): Promise<NormalizedAllowedUser<T>[]> => {
  const organizationVersions = await getOrganizationVersionsByIds(
    allowedUsers.map((allowedUser) => allowedUser.account.organizationVersionId).filter((id) => id !== null),
  )
  return allowedUsers.map((allowedUser) => {
    const orgaVersion = organizationVersions.find((ov) => ov.id === allowedUser.account.organizationVersionId)
    const readerOnly =
      !(orgaVersion && hasActiveLicence(orgaVersion)) ||
      !hasSufficientLevel(allowedUser.account.user.level, studyLevel, orgaVersion.environment)
    return { ...allowedUser, account: { ...allowedUser.account, readerOnly } }
  })
}

export const getOrganizationVersionStudiesOrderedByStartDate = async (
  organizationVersionId: string,
  displaySimplifiedStudies: boolean,
) => {
  const studies = await prismaClient.study.findMany({
    where: {
      organizationVersionId,
      simplified: displaySimplifiedStudies ? undefined : false,
    },
    include: fullStudyInclude,
    orderBy: { startDate: 'desc' },
  })
  return Promise.all(
    studies.map(async (study) => ({
      ...study,
      allowedUsers: await normalizeAllowedUsers(study.allowedUsers, study.level),
    })),
  )
}

export const getAllowedStudiesByAccount = async (user: UserSession) => {
  const accountOrganizationVersions = await getAccountOrganizationVersions(user.accountId)

  // Be carefull: study on this query is shown to a lot of user
  // Never display sensitive data here (like emission source)
  const studies = await prismaClient.study.findMany({
    where: {
      OR: [
        {
          AND: [
            {
              organizationVersionId: {
                in: accountOrganizationVersions.map((organizationVersion) => organizationVersion.id),
              },
            },
            ...(isAdmin(user.role)
              ? []
              : [{ isPublic: true, level: { in: getAllowedLevels(user.level, user.environment) } }]),
          ],
        },
        { allowedUsers: { some: { accountId: user.accountId } } },
        { contributors: { some: { accountId: user.accountId } } },
      ],
    },
  })
  return filterAllowedStudies(user, studies)
}

export const getExternalAllowedStudiesByUser = async (user: UserSession) => {
  const userOrganizationVersions = await getAccountOrganizationVersions(user.accountId)
  const studies = await prismaClient.study.findMany({
    where: {
      AND: [
        {
          organizationVersionId: {
            notIn: userOrganizationVersions.map((organizationVersion) => organizationVersion.id),
          },
        },
        {
          OR: [
            { allowedUsers: { some: { accountId: user.accountId } } },
            { contributors: { some: { accountId: user.accountId } } },
          ],
        },
      ],
    },
  })
  return filterAllowedStudies(user, studies)
}

export const getAllowedStudiesByAccountIdAndOrganizationId = async (organizationVersionIds: string[]) => {
  return prismaClient.study.findMany({
    select: {
      id: true,
      name: true,
      allowedUsers: true,
      organizationVersionId: true,
      organizationVersion: { select: { organization: { select: { name: true } } } },
    },
    where: {
      organizationVersionId: { in: organizationVersionIds },
    },
  })
}

export const getAllowedStudyIdByAccount = async (account: UserSession) => {
  const organizationVersionIds = (await getAccountOrganizationVersions(account.accountId)).map(
    (organizationVersion) => organizationVersion.id,
  )
  const isAllowedOnPublicStudies =
    account.level && getUserRoleOnPublicStudy(account, account.level) !== StudyRole.Reader
  const study = await prismaClient.study.findFirst({
    where: {
      OR: [
        { allowedUsers: { some: { accountId: account.id, role: { notIn: [StudyRole.Reader] } } } },
        ...(isAllowedOnPublicStudies
          ? [
              {
                AND: [
                  { organizationVersionId: { in: organizationVersionIds } },
                  ...(isAdmin(account.role)
                    ? []
                    : [{ isPublic: true, level: { in: getAllowedLevels(account.level, account.environment) } }]),
                ],
              },
            ]
          : []),
      ],
    },
    orderBy: { createdAt: 'desc' },
  })
  return study?.id
}

export const getAllowedStudiesByUserAndOrganization = async (
  user: UserSession,
  organizationVersionId: string,
  simplified = false,
) => {
  const organizationVersion = await prismaClient.organizationVersion.findUnique({
    where: { id: organizationVersionId },
    select: {
      id: true,
      environment: true,
      activatedLicence: true,
      parentId: true,
      parent: { select: { ...OrganizationVersionCourseAccessSelect, activatedLicence: true } },
    },
  })
  if (!organizationVersion) {
    return []
  }

  if (!user.organizationVersionId) {
    return []
  }
  const childOrganizations = await prismaClient.organizationVersion.findMany({
    where: { parentId: user.organizationVersionId },
    select: { id: true },
  })

  const studies = await prismaClient.study.findMany({
    where: {
      organizationVersionId,
      simplified,
      ...(isAdminOnOrga(user, organizationVersion)
        ? {}
        : {
            OR: [
              { allowedUsers: { some: { accountId: user.accountId } } },
              { contributors: { some: { accountId: user.accountId } } },
              { isPublic: true, organizationVersionId: user.organizationVersionId as string },
              {
                isPublic: true,
                organizationVersionId: {
                  in: childOrganizations.map((organizationVersion) => organizationVersion.id),
                },
              },
            ],
          }),
    },
  })
  return filterAllowedStudies(user, studies)
}

const fetchStudyById = cache(async (id: string) => {
  return prismaClient.study.findUnique({
    where: { id },
    include: fullStudyInclude,
  })
})

export const getStudyAllowedUsersUnfiltered = async (studyId: string) => {
  const study = await prismaClient.study.findUnique({
    where: { id: studyId },
    include: { allowedUsers: fullStudyInclude.allowedUsers },
  })
  return study ? await normalizeAllowedUsers(study.allowedUsers, study.level) : []
}

// IMPORTANT: Do not use unless you need the full study with all its fields and relations.
// Je ne gère pas pour le moment la suppresion de orgaVersionId qui n'est plus utile, car la méthode va être de moins en moins utilisée.
export const getStudyById = async (id: string, organizationVersionId: string | null, tx?: Prisma.TransactionClient) => {
  const study = tx ? await tx.study.findUnique({ where: { id }, include: fullStudyInclude }) : await fetchStudyById(id)
  if (!study) {
    return null
  }
  return { ...study, allowedUsers: await normalizeAllowedUsers(study.allowedUsers, study.level) }
}

const studyForNavbarSelect = {
  ...StudyCourseAccessSelect,
  id: true,
  name: true,
  transitionPlan: { select: { id: true } },
  simplified: true,
  level: true,
  isPublic: true,
  organizationVersion: {
    select: {
      ...OrganizationVersionCourseAccessSelect,
      id: true,
      parentId: true,
      environment: true,
      activatedLicence: true,
      parent: { select: { ...OrganizationVersionCourseAccessSelect, activatedLicence: true } },
    },
  },
  allowedUsers: {
    select: {
      role: true,
      account: { select: { id: true, user: { select: { email: true } } } },
    },
  },
} satisfies Prisma.StudySelect

type StudyForNavbar = StudyWithRoleFields & { name: string; transitionPlan: { id: string } | null }

export const getStudyForNavbar = (
  id: string,
  tx: Prisma.TransactionClient = prismaClient,
): Promise<StudyForNavbar | null> => tx.study.findUnique({ where: { id }, select: studyForNavbarSelect })

export const getStudiesForCorrectionSharing = (user: UserSession) =>
  prismaClient.study.findMany({
    where: { organizationVersion: { parentId: user.organizationVersionId, environment: user.environment } },
    select: studyForNavbarSelect,
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  })

export const getStudyOrganizationVersion = async (id: string) => {
  const study = await prismaClient.study.findUnique({
    where: { id },
    select: { organizationVersion: { select: { id: true, parentId: true } } },
  })
  return study?.organizationVersion ?? null
}

export const getStudiesForCards = async (ids: string[]) => {
  const studies = await prismaClient.study.findMany({
    where: { id: { in: ids } },
    select: {
      ...StudyCourseAccessSelect,
      id: true,
      name: true,
      archived: true,
      sourceTemplateStudyId: true,
      simplified: true,
      level: true,
      isPublic: true,
      contributors: {
        select: { accountId: true },
      },
      allowedUsers: {
        select: {
          role: true,
          account: { select: { id: true, user: { select: { email: true } } } },
        },
      },
      organizationVersion: {
        select: {
          ...OrganizationVersionCourseAccessSelect,
          id: true,
          parentId: true,
          environment: true,
          activatedLicence: true,
          parent: { select: { ...OrganizationVersionCourseAccessSelect, activatedLicence: true } },
        },
      },
    },
  })
  return Object.fromEntries(studies.map((study) => [study.id, study]))
}

export const getStudiesValidatedEmissionsSources = async (ids: string[]) => {
  const groups = await prismaClient.studyEmissionSource.groupBy({
    by: ['studyId', 'validated'],
    where: { studyId: { in: ids } },
    _count: true,
  })

  const result: Record<string, { total: number; validated: number }> = {}
  for (const id of ids) {
    result[id] = { total: 0, validated: 0 }
  }
  for (const group of groups) {
    result[group.studyId].total += group._count
    if (group.validated) {
      result[group.studyId].validated += group._count
    }
  }
  return result
}

type StudiesForCardsMap = AsyncReturnType<typeof getStudiesForCards>

export type StudyCardItem = StudiesForCardsMap[string] & {
  validatedSources: { total: number; validated: number }
}

export const getStudyCards = async (ids: string[]): Promise<StudyCardItem[]> => {
  const [cards, validatedSources] = await Promise.all([
    getStudiesForCards(ids),
    getStudiesValidatedEmissionsSources(ids),
  ])
  return ids.filter((id) => id in cards).map((id) => ({ ...cards[id], validatedSources: validatedSources[id] }))
}

export const getStudyByIds = async (ids: string[]) => {
  const studies = await prismaClient.study.findMany({
    where: { id: { in: ids } },
    include: fullStudyInclude,
  })
  return Promise.all(
    studies.map(async (study) => ({
      ...study,
      allowedUsers: await normalizeAllowedUsers(study.allowedUsers, study.level),
    })),
  )
}
export type FullStudy = Exclude<AsyncReturnType<typeof getStudyById>, null>

export const getStudyForDeletion = (id: string) =>
  prismaClient.study.findUnique({
    where: { id },
    select: {
      name: true,
      correctionDeliveries: { take: 1, select: { id: true } },
    },
  })

export const getStudyStartDate = async (id: string) => {
  const study = await prismaClient.study.findUnique({
    where: { id },
    select: { startDate: true },
  })

  if (!study) {
    return null
  }

  return study.startDate
}

export const createUserOnStudy = async (right: Prisma.UserOnStudyCreateInput, tx?: Prisma.TransactionClient) =>
  (tx ?? prismaClient).userOnStudy.create({
    data: right,
  })

export const updateUserOnStudy = (accountId: string, studyId: string, role: StudyRole) =>
  prismaClient.userOnStudy.update({
    where: {
      studyId_accountId: {
        accountId,
        studyId,
      },
    },
    data: {
      role,
    },
  })

export const getUsersOnStudy = async (studyId: string) => prismaClient.userOnStudy.findMany({ where: { studyId } })

export const deleteAccountOnStudy = async (studyId: string, accountId: string) =>
  prismaClient.userOnStudy.delete({
    where: { studyId_accountId: { studyId, accountId } },
  })

export const deleteContributor = async (studyId: string, contributor: StudyContributorDeleteParams) => {
  const where: Prisma.ContributorsWhereInput = {
    studyId,
    accountId: contributor.accountId,
  }
  if (contributor.subPosts[0] !== 'allSubPost') {
    where.subPost = contributor.subPosts[0] as SubPost
  } else if (contributor.post !== 'allPost') {
    const subPosts = subPostsByPost[contributor.post as Post]
    where.subPost = { in: subPosts }
  }

  return prismaClient.contributors.deleteMany({ where })
}

export const getUsersLevel = async (userIds: string[]) =>
  prismaClient.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, level: true },
  })

export const updateStudy = (id: string, data: Prisma.StudyUpdateInput) =>
  prismaClient.study.update({ where: { id }, data })

export const downgradeStudyUserRoles = (studyId: string, accountIds: string[]) =>
  Promise.all(
    accountIds.map((accountId) =>
      prismaClient.userOnStudy.update({
        where: { studyId_accountId: { studyId, accountId } },
        data: { role: StudyRole.Reader },
      }),
    ),
  )

export const getStudySites = (studyId: string) => prismaClient.studySite.findMany({ where: { studyId } })

export const updateStudySiteData = async (studySiteId: string, data: Prisma.StudySiteUpdateInput) => {
  return prismaClient.studySite.update({
    where: { id: studySiteId },
    data,
  })
}

export const updateStudySites = async (
  studyId: string,
  newStudySites: Prisma.StudySiteCreateManyInput[],
  deletedSiteIds: string[],
) => {
  return prismaClient.$transaction(async (transaction) => {
    const promises = []
    if (deletedSiteIds.length) {
      await transaction.studyEmissionSource.deleteMany({ where: { studyId, studySiteId: { in: deletedSiteIds } } })
      promises.push(transaction.studySite.deleteMany({ where: { id: { in: deletedSiteIds }, studyId } }))
    }
    if (newStudySites.length) {
      const siteIds = newStudySites.map((site) => site.siteId)
      const sitesWithCNC = await transaction.site.findMany({
        where: { id: { in: siteIds } },
        include: {
          cnc: {
            select: {
              seances: true,
              entrees2024: true,
              entrees2023: true,
              semainesActivite: true,
              latitude: true,
              longitude: true,
            },
          },
        },
      })

      newStudySites.forEach((studySite) => {
        const siteWithCNC = sitesWithCNC.find((s) => s.id === studySite.siteId)
        const cncData = siteWithCNC?.cnc

        const enhancedStudySite = { ...studySite }

        if (cncData) {
          Object.assign(enhancedStudySite, mapCncToStudySite(cncData, enhancedStudySite))
        }

        promises.push(
          transaction.studySite.upsert({
            where: { studyId_siteId: { studyId, siteId: studySite.siteId } },
            update: {
              ca: studySite.ca,
              etp: studySite.etp,
              volunteerNumber: studySite.volunteerNumber,
              beneficiaryNumber: studySite.beneficiaryNumber,
            },
            create: enhancedStudySite,
          }),
        )
      })
    }

    return Promise.all(promises)
  })
}

export const createStudyEmissionSource = async (data: Prisma.StudyEmissionSourceCreateInput) =>
  prismaClient.studyEmissionSource.create({ data })

export const updateEmissionSourceEmissionFactor = (emissionSourceId: string, emissionFactorId: string) =>
  prismaClient.studyEmissionSource.update({
    where: { id: emissionSourceId },
    data: { emissionFactorId },
  })

export const clearEmissionSourceEmissionFactor = (emissionSourceId: string) =>
  prismaClient.studyEmissionSource.update({
    where: { id: emissionSourceId },
    data: { emissionFactorId: null, validated: false },
  })

export const updateStudyEmissionFactorVersion = async (
  studyId: string,
  source: Import,
  importVersionId?: string,
  tx?: Prisma.TransactionClient,
) =>
  (tx ?? prismaClient).studyEmissionFactorVersion.update({
    where: { studyId_source: { studyId, source } },
    data: { importVersionId },
  })

export const deleteStudy = async (id: string) => {
  return prismaClient.$transaction(async (transaction) => {
    const studySites = await getStudySites(id)

    const tagFamilies = await transaction.studyTagFamily.findMany({
      where: { studyId: id },
      select: { id: true },
    })

    await Promise.all(
      tagFamilies.map((tagFamily) => {
        transaction.studyTagFamily.update({
          where: { id: tagFamily.id },
          data: { tags: undefined },
        })
      }),
    )

    await Promise.all([
      transaction.userOnStudy.deleteMany({ where: { studyId: id } }),
      transaction.studyTag.deleteMany({ where: { familyId: { in: tagFamilies.map((f) => f.id) } } }),
      transaction.studyTagFamily.deleteMany({ where: { studyId: id } }),
      transaction.studyEmissionSource.deleteMany({ where: { studyId: id } }),
      transaction.contributors.deleteMany({ where: { studyId: id } }),
      transaction.studySite.deleteMany({ where: { studyId: id } }),
      transaction.document.deleteMany({ where: { studyId: id } }),
      transaction.studyComment.deleteMany({ where: { studyId: id } }),
      transaction.studyEmissionFactorVersion.deleteMany({ where: { studyId: id } }),
      transaction.studyExport.deleteMany({ where: { studyId: id } }),
      transaction.engagementAction.deleteMany({ where: { studyId: id } }),
      ...studySites.map((studySite) => transaction.openingHours.deleteMany({ where: { studySiteId: studySite.id } })),
      transaction.transitionPlan.deleteMany({ where: { studyId: id } }),
    ])
    await transaction.study.delete({ where: { id } })
  })
}

export const createContributorOnStudy = (
  accountId: string,
  subPosts: SubPost[],
  data: Omit<Prisma.ContributorsCreateManyInput, 'accountId' | 'subPost'>,
  tx?: Prisma.TransactionClient,
) =>
  (tx ?? prismaClient).contributors.createMany({
    data: subPosts.map((subPost) => ({ ...data, accountId, subPost })),
    skipDuplicates: true,
  })

export const getStudiesSitesFromIds = async (siteIds: string[]) =>
  prismaClient.studySite.findMany({
    where: {
      id: {
        in: siteIds,
      },
    },
    include: {
      study: {
        select: {
          ...StudyCourseAccessSelect,
          id: true,
          name: true,
          isPublic: true,
          level: true,
          allowedUsers: { select: { accountId: true } },
          contributors: { select: { accountId: true } },
          organizationVersionId: true,
          simplified: true,
          organizationVersion: {
            select: {
              ...OrganizationVersionCourseAccessSelect,
              id: true,
              environment: true,
              activatedLicence: true,
              parent: { select: { ...OrganizationVersionCourseAccessSelect, activatedLicence: true } },
              isCR: true,
              parentId: true,
              organization: {
                select: { id: true },
              },
            },
          },
        },
      },
      site: {
        select: {
          name: true,
          organization: {
            select: {
              id: true,
              name: true,
              organizationVersions: {
                select: {
                  isCR: true,
                },
              },
            },
          },
          cnc: {
            select: {
              id: true,
              numberOfProgrammedFilms: true,
              latitude: true,
              longitude: true,
              seances: true,
              entrees2024: true,
              entrees2023: true,
              semainesActivite: true,
            },
          },
        },
      },
      cncVersion: {
        select: {
          id: true,
          year: true,
        },
      },
      situation: true,
    },
  })

export const getSourceCutImportVersionIds = async () => {
  const cutFeLegifrance = (await getEnvVar('FE_LEGIFRANCE_VERSION', Environment.CUT)) || ''
  const cutFeBaseEmpreinte = (await getEnvVar('FE_BASE_EMPREINTE_VERSION', Environment.CUT)) || ''
  return prismaClient.emissionFactorImportVersion.findMany({
    select: { id: true, source: true },
    where: {
      OR: [
        { source: Import.CUT },
        { name: cutFeLegifrance, source: Import.Legifrance },
        { name: cutFeBaseEmpreinte, source: Import.BaseEmpreinte },
      ],
    },
    orderBy: { createdAt: 'desc' },
    distinct: ['source'],
  })
}

export const getSourceEnvironmentImportVersionIds = async (
  environment: Environment,
): Promise<{ id: string; source: Import }[]> => {
  const sources = await getSourcesForEnv(environment)
  return prismaClient.emissionFactorImportVersion.findMany({
    select: { id: true, source: true },
    where: {
      source: { in: sources },
    },
    orderBy: { createdAt: 'desc' },
    distinct: ['source'],
  })
}

export const getStudyCreationEmissionFactorVersions = async (
  environment: Environment,
  tx?: Prisma.TransactionClient,
) => {
  const sources = (await getSourcesForEnv(environment)).filter(
    (source) => source !== Import.Manual && source !== Import.CUT,
  )
  if (sources.length === 0) {
    throw new Error(`No emission factor import sources configured for ${environment}`)
  }

  return (tx ?? prismaClient).emissionFactorImportVersion.findMany({
    select: { id: true, source: true, name: true },
    where: { source: { in: sources } },
    orderBy: { createdAt: 'desc' },
  })
}

export const getDefaultStudyEmissionFactorVersions = async (
  environment: Environment,
  hasGHGP: boolean,
  tx?: Prisma.TransactionClient,
  inheritedVersions?: { source: Import; importVersionId: string }[],
): Promise<{ source: Import; importVersionId: string }[]> => {
  const availableVersions = await getStudyCreationEmissionFactorVersions(environment, tx)
  const inherited = inheritedVersions ?? []
  const sources = [...new Set(availableVersions.map(({ source }) => source))].filter(
    (source) => (source !== Import.AIB || hasGHGP) && !inherited.some((version) => version.source === source),
  )
  const defaults = await (tx ?? prismaClient).environmentDefaultEmissionFactorVersion.findMany({
    where: { environment, source: { in: sources } },
    select: { source: true, importVersionId: true, importVersion: { select: { source: true } } },
  })

  if (sources.includes(Import.AIB) && !defaults.some(({ source }) => source === Import.AIB)) {
    const latestAib = availableVersions.find(({ source }) => source === Import.AIB)
    if (latestAib) {
      defaults.push({ source: Import.AIB, importVersionId: latestAib.id, importVersion: { source: Import.AIB } })
    }
  }

  if (
    (sources.length === 0 && inherited.length === 0) ||
    (inheritedVersions !== undefined &&
      hasGHGP &&
      !inherited.some(({ source }) => source === Import.AIB) &&
      !availableVersions.some(({ source }) => source === Import.AIB)) ||
    sources.some(
      (source) => !defaults.some((version) => version.source === source && version.importVersion.source === source),
    )
  ) {
    console.error('getDefaultStudyEmissionFactorVersions: missing or invalid defaults', { environment, sources })
    throw new Error('missingDefaultEmissionFactorVersions')
  }

  return [...inherited, ...defaults.map(({ source, importVersionId }) => ({ source, importVersionId }))]
}

export const getSourcesLatestImportVersionId = async (sources: Import[]) =>
  prismaClient.emissionFactorImportVersion.findMany({
    select: { id: true, source: true },
    where: { source: { in: sources } },
    orderBy: { createdAt: 'desc' },
    distinct: ['source'],
  })

export const getSourceLatestImportVersionId = async (source: Import, transaction?: Prisma.TransactionClient) =>
  (transaction || prismaClient).emissionFactorImportVersion.findFirst({
    select: { id: true, source: true },
    where: { source },
    orderBy: { createdAt: 'desc' },
  })

export const getStudySourceImportVersion = async (
  source: Import,
  environment: Environment,
  tx?: Prisma.TransactionClient,
) => {
  if (!isCourseEnvironment(environment)) {
    return getSourceLatestImportVersionId(source, tx)
  }

  const defaultVersion = await (tx ?? prismaClient).environmentDefaultEmissionFactorVersion.findUnique({
    where: { environment_source: { environment, source } },
    select: { importVersionId: true, importVersion: { select: { source: true } } },
  })
  if (!defaultVersion && source === Import.AIB) {
    return getSourceLatestImportVersionId(source, tx)
  }
  if (!defaultVersion || defaultVersion.importVersion.source !== source) {
    console.error('getStudySourceImportVersion: missing or invalid default', { environment, source })
    return null
  }
  return { id: defaultVersion.importVersionId, source }
}

export const upsertStudyExport = async (studyId: string, types: Export[], control: ControlMode) =>
  prismaClient.studyExport.upsert({
    where: { studyId },
    update: { types, control },
    create: { studyId, types, control },
  })

export const countOrganizationStudiesFromOtherUsers = async (organizationVersionId: string, accountId: string) =>
  prismaClient.study.count({ where: { organizationVersionId, createdById: { not: accountId } } })

export const updateStudyOpeningHours = async (
  studySiteId: string,
  openingHours: ChangeStudyCinemaCommand['openingHours'],
  openingHoursHoliday: ChangeStudyCinemaCommand['openingHoursHoliday'],
) => {
  await prismaClient.$transaction(async (prisma) => {
    const existingOpeningHours = await prisma.openingHours.findMany({
      where: { studySiteId },
      select: { id: true },
    })
    const mergedOpeningHours = [...Object.values(openingHours || {}), ...Object.values(openingHoursHoliday || {})]

    const existingIds = new Set(existingOpeningHours.map((openingHour) => openingHour.id))
    const updateIds = new Set(mergedOpeningHours.map((openingHour) => openingHour.id))

    const openingHourIdsToDelete = [...existingIds].filter((id) => !updateIds.has(id))

    if (openingHourIdsToDelete.length > 0) {
      await prisma.openingHours.deleteMany({
        where: { id: { in: openingHourIdsToDelete } },
      })
    }

    await prismaClient.$transaction(async (prisma) => {
      await Promise.all(
        mergedOpeningHours
          .map((openingHour) => {
            if (!openingHour.id) {
              return prisma.openingHours.create({
                data: {
                  ...openingHour,
                  studySite: { connect: { id: studySiteId } },
                },
              })
            }

            return prisma.openingHours.update({
              where: { id: openingHour.id },
              data: openingHour,
            })
          })
          .filter((promise) => promise !== undefined),
      )
    })
  })
}

export const deleteStudyMemberFromOrganization = async (accountId: string, organizationVersionIds: string[]) => {
  const studies = await getAllowedStudiesByAccountIdAndOrganizationId(organizationVersionIds)
  return prismaClient.userOnStudy.deleteMany({
    where: { accountId, studyId: { in: studies.map((study) => study.id) } },
  })
}

export const upsertStudyTemplate = async (template: DuplicableStudy, environment: Environment, studyId: string) =>
  prismaClient.studyTemplate.upsert({
    where: { environment_template_studyId: { environment, template, studyId } },
    update: {},
    create: { environment, template, studyId },
  })

export const getStudyTemplates = async (
  template: DuplicableStudy,
  environment: Environment,
  tx?: Prisma.TransactionClient,
) =>
  (tx ?? prismaClient).studyTemplate.findMany({
    where: { environment, template },
    orderBy: { id: 'asc' },
  })

export const createEmissionSourceTags = async (
  emissionSourceTags: Prisma.EmissionSourceTagCreateManyInput[],
  tx?: Prisma.TransactionClient,
) =>
  (tx ?? prismaClient).emissionSourceTag.createMany({
    data: emissionSourceTags,
  })

export const getOrganizationStudiesBeforeDate = (organizationVersionId: string, date: Date) =>
  prismaClient.study.findMany({
    select: { id: true, name: true },
    where: { organizationVersionId, startDate: { lt: date } },
  })

export const createStudyComment = async (data: Prisma.StudyCommentCreateInput) =>
  prismaClient.studyComment.create({ data })

export const getStudyCommentsWithStudyIdAndSubPost = async (studyId: string, subPost?: SubPost | null) => {
  return prismaClient.studyComment.findMany({
    where: { studyId, subPost },
    include: {
      author: {
        select: {
          id: true,
          user: {
            select: {
              email: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  })
}
export type FullStudyComments = Exclude<AsyncReturnType<typeof getStudyCommentsWithStudyIdAndSubPost>, null>
export type FullStudyComment = FullStudyComments[0]

export const getStudyCommentsFromOrganizationVersionId = async (
  organizationVersionId: string,
  status: CommentStatus,
) => {
  return prismaClient.studyComment.findMany({
    where: { study: { organizationVersionId: organizationVersionId }, status },
    include: {
      author: {
        select: {
          id: true,
          user: {
            select: {
              email: true,
            },
          },
        },
      },
      study: {
        select: {
          name: true,
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  })
}

export type OrganizationVersionWithStudyComments = Exclude<
  AsyncReturnType<typeof getStudyCommentsFromOrganizationVersionId>,
  null
>

export const getStudyCommentsCountFromOrganizationVersionId = async (
  organizationVersionId: string,
  status: CommentStatus,
) => {
  return prismaClient.studyComment.count({
    where: { study: { organizationVersionId: organizationVersionId }, status },
  })
}

export const getPendingStudyCommentsCountFromAuthor = async (authorId: string) => {
  return prismaClient.studyComment.count({
    where: { authorId, status: CommentStatus.PENDING },
  })
}

export const updateStudyComment = async (id: string, data: Prisma.StudyCommentUpdateInput) =>
  prismaClient.studyComment.update({
    where: { id },
    data,
  })

export const deleteStudyComment = async (id: string) =>
  prismaClient.studyComment.delete({
    where: { id },
  })

export const getEngagementActions = (studyId: string, tx: Prisma.TransactionClient = prismaClient) =>
  tx.engagementAction.findMany({
    where: { studyId },
    include: { sites: { include: { site: true } } },
  })

export const getEngagementActionById = (id: string) =>
  prismaClient.engagementAction.findUnique({
    where: { id },
  })

export const createEngagementAction = async (
  data: Prisma.EngagementActionCreateInput,
  tx: Prisma.TransactionClient = prismaClient,
) => tx.engagementAction.create({ data })

export const updateEngagementAction = async (id: string, data: Prisma.EngagementActionUpdateInput) =>
  prismaClient.engagementAction.update({ where: { id }, data })

export const deleteEngagementAction = async (id: string) => prismaClient.engagementAction.delete({ where: { id } })

export const addSourceToStudy = async (source: Import, studyId: string) => {
  const study = await prismaClient.study.findFirst({
    where: { id: studyId },
    select: {
      id: true,
      organizationVersion: {
        select: { environment: true },
      },
    },
  })

  if (!study || !(await getSourcesForEnv(study.organizationVersion.environment)).includes(source)) {
    return
  }

  const importVersion = await getStudySourceImportVersion(source, study.organizationVersion.environment)
  if (!importVersion) {
    return
  }

  await prismaClient.studyEmissionFactorVersion.createMany({
    data: { studyId: study.id, source, importVersionId: importVersion.id },
    skipDuplicates: true,
  })
}

export const removeSourceToStudy = async (source: Import, studyId: string) =>
  prismaClient.$transaction(async (tx) => {
    await tx.studyEmissionSource.updateMany({
      where: { studyId, emissionFactor: { importedFrom: source } },
      data: { emissionFactorId: null, validated: false },
    })

    const emissionFactorVersion = await tx.studyEmissionFactorVersion.findFirst({
      where: { studyId, source },
    })

    if (emissionFactorVersion) {
      await tx.studyEmissionFactorVersion.delete({
        where: { studyId_source: { studyId, source } },
      })
    }
  })

export const removeSourceToAllStudies = async (source: Import) => {
  await prismaClient.$transaction(async (tx) => {
    await tx.studyEmissionSource.updateMany({
      where: {
        emissionFactor: { importedFrom: source },
        study: {
          exports: {
            NOT: {
              types: { has: Export.GHGP },
            },
          },
        },
      },
      data: { emissionFactorId: null, validated: false },
    })

    await tx.studyEmissionFactorVersion.deleteMany({
      where: {
        source,
        study: {
          exports: {
            NOT: {
              types: { has: Export.GHGP },
            },
          },
        },
      },
    })
  })
}

export const getMinimalStudyForRights = async (studyId: string) => {
  const studyFromDB = await prismaClient.study.findFirst({
    where: { id: studyId },
    select: {
      ...StudyCourseAccessSelect,
      id: true,
      level: true,
      isPublic: true,
      simplified: true,
      name: true,
      startDate: true,
      endDate: true,
      resultsUnit: true,
      organizationVersion: {
        select: {
          ...OrganizationVersionCourseAccessSelect,
          id: true,
          parentId: true,
          environment: true,
          activatedLicence: true,
          parent: { select: { ...OrganizationVersionCourseAccessSelect, activatedLicence: true, id: true } },
          organization: { select: { name: true } },
        },
      },
      emissionFactorVersions: {
        select: {
          id: true,
          importVersionId: true,
        },
      },
      allowedUsers: {
        select: {
          role: true,
          accountId: true,
          account: {
            select: {
              id: true,
              organizationVersionId: true,
              organizationVersion: { select: { id: true, activatedLicence: true } },
              user: { select: { email: true, level: true } },
            },
          },
        },
      },
      contributors: {
        select: {
          accountId: true,
          account: {
            select: {
              id: true,
              organizationVersion: { select: { id: true, activatedLicence: true } },
              user: { select: { email: true, level: true } },
            },
          },
          subPost: true,
        },
      },
    },
  })

  if (!studyFromDB) {
    return null
  }

  const allowedUsers = await normalizeAllowedUsers(studyFromDB.allowedUsers, studyFromDB.level)
  return {
    ...studyFromDB,
    allowedUsers,
  }
}
export type MinimalStudyForRights = Exclude<Awaited<ReturnType<typeof getMinimalStudyForRights>>, null>

export const getStudySitesWithName = (studyId: string): Promise<StudySiteWithNameList> =>
  prismaClient.studySite.findMany({
    where: { studyId },
    select: {
      id: true,
      etp: true,
      ca: true,
      volunteerNumber: true,
      beneficiaryNumber: true,
      openingHours: true,
      numberOfOpenDays: true,
      numberOfSessions: true,
      numberOfTickets: true,
      cncVersion: {
        select: {
          id: true,
          year: true,
        },
      },
      site: {
        select: {
          name: true,
          id: true,
          cnc: true,
          postalCode: true,
          city: true,
          establishmentYear: true,
        },
      },
    },
  })

export type StudySiteWithNameList = {
  id: string
  etp: number
  ca: number
  volunteerNumber: number | null
  beneficiaryNumber: number | null
  openingHours: OpeningHours[]
  numberOfOpenDays: number | null
  numberOfSessions: number | null
  numberOfTickets: number | null
  cncVersion: { id: string; year: number } | null
  site: {
    name: string
    id: string
    postalCode: string | null
    city: string | null
    establishmentYear: string | null
    cnc: Cnc | null
  }
}[]

export type StudyWithReadRights = {
  id: string
  name?: string
  organizationVersion: {
    id: string
    parentId: string | null
    environment: Environment
    organization: { name: string }
  }
  isPublic: boolean
  allowedUsers: FullStudy['allowedUsers']
  contributors: { accountId: string }[]
  level: Level
  simplified: boolean
}
