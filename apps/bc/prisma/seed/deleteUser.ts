import type { PrismaClient } from '@abc-transitionbascarbone/common/db'
import {
  ActionIndicatorType,
  ActionPotentialDeduction,
  CommentStatus,
  DayOfWeek,
  EmissionFactorStatus,
  EngagementPhase,
  Environment,
  Import,
  Level,
  Role,
  StudyRole,
  SubPost,
  TrajectoryType,
  Unit,
  UserChecklist,
  UserStatus,
} from '@abc-transitionbascarbone/common/db/enums'
import { createDeleteUserIdentity } from '../../../../packages/common/db/prisma/seed/deleteUser'

export const createDeleteUserBcData = async (prisma: PrismaClient) => {
  const { organization, user, successor } = await createDeleteUserIdentity(prisma)
  const version = await prisma.organizationVersion.create({
    data: { organizationId: organization.id, environment: Environment.BC, onboarded: true },
  })
  const account = await prisma.account.create({
    data: {
      userId: user.id,
      organizationVersionId: version.id,
      environment: Environment.BC,
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      userApplicationSettings: { create: {} },
    },
  })
  const successorAccount = await prisma.account.create({
    data: {
      userId: successor.id,
      organizationVersionId: version.id,
      environment: Environment.BC,
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
    },
  })
  await prisma.organizationVersion.update({ where: { id: version.id }, data: { onboarderId: account.id } })
  await prisma.userCheckedStep.create({ data: { accountId: account.id, step: UserChecklist.CreateAccount } })

  const site = await prisma.site.create({ data: { organizationId: organization.id, name: 'Site de test', etp: 10 } })
  const study = await prisma.study.create({
    data: {
      name: 'Suppression - étude partagée',
      createdById: account.id,
      organizationVersionId: version.id,
      isPublic: false,
      startDate: new Date('2024-01-01'),
      endDate: new Date('2024-12-31'),
      level: Level.Advanced,
      allowedUsers: {
        create: [
          { accountId: account.id, role: StudyRole.Editor },
          { accountId: successorAccount.id, role: StudyRole.Validator },
        ],
      },
      contributors: { create: { accountId: account.id, subPost: SubPost.CombustiblesFossiles } },
      sites: {
        create: {
          siteId: site.id,
          etp: 10,
          ca: 0,
          openingHours: { create: { day: DayOfWeek.Monday, isHoliday: false } },
          situation: {
            create: { situation: {}, listLayoutSituations: [], publicodesVersion: 'seed', modelVersion: 'seed' },
          },
        },
      },
      tagFamilies: { create: { name: 'Famille de test', tags: { create: { name: 'Tag de test' } } } },
      flows: {
        create: {
          name: 'Document de test',
          type: 'text/plain',
          bucketETag: 'seed',
          bucketKey: 'seed/delete-user',
          uploaderId: account.id,
        },
      },
      StudyComment: {
        create: [
          { comment: 'Commentaire à supprimer', status: CommentStatus.PENDING, authorId: account.id },
          {
            comment: 'Commentaire à conserver',
            status: CommentStatus.VALIDATED,
            authorId: successorAccount.id,
            validatedById: account.id,
          },
        ],
      },
      exports: { create: {} },
      engagementActions: {
        create: {
          name: 'Mobilisation de test',
          date: new Date('2024-01-01'),
          targets: [],
          steps: 'Étape de test',
          phase: EngagementPhase.AwarnessAndOutreach,
          description: 'Mobilisation de test',
        },
      },
    },
    include: { sites: true, tagFamilies: { include: { tags: true } } },
  })
  const studySite = study.sites[0]
  const tag = study.tagFamilies[0].tags[0]
  const emissionFactor = await prisma.emissionFactor.create({
    data: {
      importedFrom: Import.Manual,
      importedId: 'delete-user-seed',
      organizationId: organization.id,
      status: EmissionFactorStatus.Valid,
      totalCo2: 1,
      unit: Unit.KG,
      isMonetary: false,
      subPosts: [SubPost.CombustiblesFossiles],
      metaData: { create: { language: 'fr', title: 'Facteur de test' } },
    },
  })
  await prisma.studyEmissionSource.create({
    data: {
      studyId: study.id,
      studySiteId: studySite.id,
      name: 'Saisie de test',
      subPost: SubPost.CombustiblesFossiles,
      value: 100,
      emissionFactorId: emissionFactor.id,
      lastEditorId: account.id,
      emissionSourceTags: { create: { tagId: tag.id } },
    },
  })
  const secondStudy = await prisma.study.create({
    data: {
      name: 'Suppression - étude liée',
      createdById: successorAccount.id,
      organizationVersionId: version.id,
      isPublic: false,
      startDate: new Date('2023-01-01'),
      endDate: new Date('2023-12-31'),
      level: Level.Initial,
      allowedUsers: { create: { accountId: account.id, role: StudyRole.Reader } },
    },
  })
  await prisma.transitionPlan.create({
    data: {
      studyId: study.id,
      transitionPlanStudies: { create: { studyId: secondStudy.id } },
      externalStudies: { create: { name: 'Étude externe', date: new Date('2023-01-01'), totalCo2Kg: 1000 } },
      actions: {
        create: {
          title: 'Action de test',
          potentialDeduction: ActionPotentialDeduction.Quantity,
          indicators: { create: { type: ActionIndicatorType.FollowUp, description: 'Indicateur de test' } },
          steps: { create: { title: 'Étape de test', order: 1 } },
          sites: { create: { studySiteId: studySite.id } },
          tags: { create: { studyTagId: tag.id } },
          subPosts: { create: { subPost: SubPost.CombustiblesFossiles } },
        },
      },
      trajectories: {
        create: {
          name: 'Trajectoire de test',
          type: TrajectoryType.CUSTOM,
          objectives: {
            create: {
              targetYear: 2030,
              reductionRate: 20,
              sites: { create: { studySiteId: studySite.id } },
              tags: { create: { studyTagId: tag.id } },
              subPosts: { create: { subPost: SubPost.CombustiblesFossiles } },
            },
          },
        },
      },
    },
  })
}
