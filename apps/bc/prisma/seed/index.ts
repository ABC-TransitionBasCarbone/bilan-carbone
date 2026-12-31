import { DefaultStudyTags } from '@/constants/tag.constants'
import { reCreateBegesRules, reCreateGHGPRules } from '@/db/exports'
import { getSectenVersion, updateSectenVersion } from '@/scripts/secten/secten'
import { getAllowedLevels } from '@/utils/study'
import type { Account, User } from '@abc-transitionbascarbone/common/db'
import { PrismaClient } from '@abc-transitionbascarbone/common/db'
import {
  CourseSessionTraineeOrganizationStatus,
  CourseSessionType,
  EmissionFactorBase,
  EmissionFactorStatus,
  Environment,
  Import,
  Level,
  Role,
  StudyRole,
  SubPost,
  Unit,
  UserChecklist,
  UserStatus,
} from '@abc-transitionbascarbone/common/db/enums'
import { signPassword } from '@abc-transitionbascarbone/common/utils/auth'
import { environmentsWithChecklist } from '@abc-transitionbascarbone/common/utils/environments'
import { faker } from '@faker-js/faker'
import { PrismaPg } from '@prisma/adapter-pg'

import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { Command } from 'commander'
import { ACTUALITIES } from '../legacy_data/actualities'
import { SECTEN_SEED_DATA } from './sectenSeedData'
import { createRealStudy } from './study'
import { getClicksonRoleFromBase, getEnvRoleFromBase, getRolesFromEnvironment } from './utils'

import type { BCEnvironment } from '@/types/environment'
import { getValidSubPostsForEnvironment } from '@/utils/importEmissionSources.utils'

const program = new Command()

type userAndAccountsAndOrganizationVersion = {
  user: User
  accounts: {
    account: Account
    organizationVersion: { organizationId: string | null }
  }[]
}

const adapter = new PrismaPg({
  connectionString: process.env.POSTGRES_PRISMA_URL,
})

const prisma = new PrismaClient({
  adapter,
}) as PrismaClient

const { MIP: _, ...BCEnvironment } = Environment

const users = async () => {
  const studyTemplateOrganizationId = process.env.STUDY_TEMPLATE_ORGANIZATION_ID
  if (!studyTemplateOrganizationId) {
    throw new Error('STUDY_TEMPLATE_ORGANIZATION_ID is not configured')
  }

  await prisma.emissionFactorPartMetaData.deleteMany()
  await prisma.emissionFactorPart.deleteMany()
  await prisma.emissionFactorMetaData.deleteMany()
  await prisma.emissionFactorVersion.deleteMany()
  await prisma.emissionFactor.deleteMany()

  await prisma.emissionSourceTag.deleteMany()
  await prisma.studyTag.deleteMany()
  await prisma.studyTagFamily.deleteMany()

  await prisma.userOnStudy.deleteMany()
  await prisma.studyExport.deleteMany()
  await prisma.studyEmissionSource.deleteMany()
  await prisma.studyEmissionFactorVersion.deleteMany()
  await prisma.contributors.deleteMany()

  await prisma.openingHours.deleteMany()
  await prisma.studySite.deleteMany()
  await prisma.document.deleteMany()
  await prisma.transitionPlan.deleteMany()
  await prisma.studyTemplate.deleteMany()
  await prisma.study.deleteMany()

  await prisma.environmentDefaultEmissionFactorVersion.deleteMany()
  await prisma.emissionFactorImportVersion.deleteMany()

  await prisma.response.deleteMany()
  await prisma.site.deleteMany()
  await prisma.userCheckedStep.deleteMany()
  await prisma.userApplicationSettings.deleteMany()
  await prisma.account.deleteMany()

  await prisma.accountOnCampaign.deleteMany()
  await prisma.campaign.deleteMany()
  await prisma.accountMip.deleteMany()

  await prisma.user.deleteMany()

  await prisma.organizationVersion.deleteMany()
  await prisma.modelCampaign.deleteMany()
  await prisma.organizationVersionMip.deleteMany()
  await prisma.organization.deleteMany()

  await prisma.cnc.deleteMany()

  await prisma.deactivatableFeatureStatus.deleteMany()

  await prisma.courseSession.deleteMany()
  await prisma.courseOrganism.deleteMany()

  await prisma.cnc.create({
    data: {
      cncCode: '1321',
      nom: 'PATHE',
      codeInsee: '75102',
      commune: 'Paris 2e Arrondissement',
      ecrans: 21,
    },
  })

  const unOnboardedOrganization = await prisma.organization.create({
    data: {
      name: faker.company.name(),
      wordpressId: faker.finance.accountNumber(14),
      siret: faker.finance.accountNumber(14),
    },
  })

  const unOnboardedOrganizationVersion = await prisma.organizationVersion.create({
    data: {
      isCR: false,
      onboarded: false,
      organizationId: unOnboardedOrganization.id,
      environment: Environment.BC,
    },
  })

  const onboardingPassword = await signPassword('onboarding1234')
  const onboarding = await prisma.user.create({
    data: {
      email: 'onboarding@yopmail.com',
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      password: onboardingPassword,
      level: Level.Initial,
    },
  })

  await prisma.account.create({
    data: {
      organizationVersionId: unOnboardedOrganizationVersion.id,
      role: Role.COLLABORATOR,
      userId: onboarding.id,
      environment: Environment.BC,
      status: UserStatus.IMPORTED,
    },
  })
  const onboardingNotTrained = await prisma.user.create({
    data: {
      email: 'onboardingnottrained@yopmail.com',
      password: onboardingPassword,
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
    },
  })

  await prisma.account.create({
    data: {
      organizationVersionId: unOnboardedOrganizationVersion.id,
      role: Role.COLLABORATOR,
      userId: onboardingNotTrained.id,
      environment: Environment.BC,
      status: UserStatus.IMPORTED,
    },
  })

  const clientLessOrganization = await prisma.organization.create({
    data: {
      name: faker.company.name(),
      wordpressId: faker.finance.accountNumber(14),
      siret: faker.finance.accountNumber(14),
    },
  })

  const clientLessOrganizationVersion = await prisma.organizationVersion.create({
    data: {
      isCR: true,
      onboarded: true,
      organizationId: clientLessOrganization.id,
      environment: Environment.BC,
    },
  })

  const clientLessUser = await prisma.user.create({
    data: {
      email: 'clientless@yopmail.com',
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      password: await signPassword(`client1234`),
      level: Level.Initial,
    },
  })

  await prisma.account.create({
    data: {
      organizationVersionId: clientLessOrganizationVersion.id,
      role: Role.COLLABORATOR,
      userId: clientLessUser.id,
      environment: Environment.BC,
      status: UserStatus.ACTIVE,
    },
  })

  const organizationVersionCutSignup = await prisma.organizationVersion.create({
    data: {
      environment: Environment.CUT,
      organizationId: (
        await prisma.organization.create({
          data: {
            name: faker.company.name(),
            wordpressId: '1234567891234',
          },
        })
      ).id,
    },
  })

  await prisma.account.create({
    data: {
      organizationVersionId: organizationVersionCutSignup.id,
      role: Role.ADMIN,
      environment: Environment.CUT,
      status: UserStatus.ACTIVE,
      userId: (
        await prisma.user.create({
          data: {
            email: 'cut-admin-test@yopmail.com',
            firstName: faker.person.firstName(),
            lastName: faker.person.lastName(),
            password: await signPassword('password'),
          },
        })
      ).id,
    },
  })

  const organizations = await prisma.organization.createManyAndReturn({
    data: Array.from({ length: 10 }).map((_, index) => ({
      ...(index === 0 ? { id: studyTemplateOrganizationId } : {}),
      name: faker.company.name(),
      wordpressId: faker.finance.accountNumber(14),
      siret: faker.finance.accountNumber(14),
    })),
  })

  const organizationVersions = await prisma.organizationVersion.createManyAndReturn({
    data: organizations.map((organization, index) => ({
      organizationId: organization.id,
      isCR: index % 2 === 1,
      onboarded: true,
      environment: Environment.BC,
      activatedLicence: [new Date().getFullYear()],
    })),
  })

  const organizationVersionsCUT = await prisma.organizationVersion.createManyAndReturn({
    data: organizations.map((organization) => ({
      organizationId: organization.id,
      isCR: false,
      onboarded: false,
      environment: Environment.CUT,
      activatedLicence: [],
    })),
  })

  const organizationVersionsTILT = await prisma.organizationVersion.createManyAndReturn({
    data: organizations.map((organization, index) => ({
      organizationId: organization.id,
      isCR: index % 2 === 1,
      onboarded: false,
      environment: Environment.TILT,
      activatedLicence: [],
    })),
  })

  const organizationVersionsClickson = await prisma.organizationVersion.createManyAndReturn({
    data: organizations.map((organization) => ({
      organizationId: organization.id,
      isCR: false,
      onboarded: false,
      environment: Environment.CLICKSON,
      activatedLicence: [],
    })),
  })

  const organizationVersionsBCCourse = await prisma.organizationVersion.createManyAndReturn({
    data: organizations.map((organization) => ({
      organizationId: organization.id,
      isCR: false,
      onboarded: false,
      environment: Environment.COURSE_BC,
      activatedLicence: [],
    })),
  })
  const organizationVersionsTILTCourse = await prisma.organizationVersion.createManyAndReturn({
    data: organizations.map((organization) => ({
      organizationId: organization.id,
      isCR: false,
      onboarded: false,
      environment: Environment.COURSE_TILT,
      activatedLicence: [],
    })),
  })

  const crOrganizationVersions = organizationVersions.filter((organization) => organization.isCR)
  const regularOrganizationVersions = organizationVersions.filter((organization) => !organization.isCR)

  await prisma.user.create({
    data: {
      email: 'pending@yopmail.com',
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      password: null,
      level: Level.Initial,
      accounts: {
        create: {
          organizationVersionId: regularOrganizationVersions[0].id,
          role: Role.COLLABORATOR,
          environment: Environment.BC,
          status: UserStatus.PENDING_REQUEST,
        },
      },
    },
  })

  const regularTiltOrganizationVersions = organizationVersionsTILT.filter((organization) => !organization.isCR)
  const crTiltOrganizationVersions = organizationVersionsTILT.filter((organization) => organization.isCR)

  const environmentOrganizationVersions = {
    [Environment.BC]: regularOrganizationVersions,
    [Environment.CUT]: organizationVersionsCUT,
    [Environment.TILT]: regularTiltOrganizationVersions,
    [Environment.CLICKSON]: organizationVersionsClickson,
    [Environment.COURSE_BC]: organizationVersionsBCCourse,
    [Environment.COURSE_TILT]: organizationVersionsTILTCourse,
  }

  const childOrganizations = await prisma.organization.createManyAndReturn({
    data: Array.from({ length: 50 }).map(() => ({
      name: faker.company.name(),
    })),
  })

  await Promise.all([
    prisma.emissionFactor.create({
      data: {
        importedFrom: Import.Manual,
        status: EmissionFactorStatus.Valid,
        totalCo2: 111,
        completeness: 4,
        reliability: 5,
        technicalRepresentativeness: 5,
        temporalRepresentativeness: 5,
        importedId: '1',
        unit: Unit.KG,
        isMonetary: false,
        subPosts: [SubPost.MetauxPlastiquesEtVerre],
        metaData: {
          create: {
            language: 'fr',
            title: 'FE Test 1',
          },
        },
      },
    }),
    prisma.emissionFactor.create({
      data: {
        importedFrom: Import.Manual,
        status: EmissionFactorStatus.Valid,
        totalCo2: 123,
        geographicRepresentativeness: 3,
        completeness: 1,
        reliability: 5,
        technicalRepresentativeness: 5,
        temporalRepresentativeness: 5,
        importedId: '2',
        unit: Unit.KG_DRY_MATTER,
        isMonetary: false,
        subPosts: [SubPost.MetauxPlastiquesEtVerre],
        metaData: {
          create: {
            language: 'fr',
            title: 'FE Test 2',
          },
        },
      },
    }),
    prisma.emissionFactor.create({
      data: {
        importedFrom: Import.Manual,
        status: EmissionFactorStatus.Archived,
        totalCo2: 42,
        geographicRepresentativeness: 4,
        technicalRepresentativeness: 5,
        temporalRepresentativeness: 5,
        completeness: 2,
        reliability: 3,
        importedId: '3',
        unit: Unit.CAR_KM,
        isMonetary: false,
        subPosts: [SubPost.MetauxPlastiquesEtVerre],
        organizationId: regularOrganizationVersions[0]?.organizationId,
        metaData: {
          create: {
            language: 'fr',
            title: 'FE Test Archived',
          },
        },
      },
    }),
  ])

  await prisma.organizationVersion.createManyAndReturn({
    data: childOrganizations.map((childOrganization) => ({
      parentId: faker.helpers.arrayElement(crOrganizationVersions).id,
      organizationId: childOrganization.id,
      isCR: false,
      onboarded: true,
      environment: Environment.BC,
    })),
  })

  const cncRecord = await prisma.cnc.findUnique({ where: { cncCode: '1321' } })

  const sites = await prisma.site.createManyAndReturn({
    data: [...organizations, ...childOrganizations].flatMap((organization) => {
      const sitesNumber = faker.number.int({ min: 1, max: 5 })
      return Array.from({ length: sitesNumber }).map((_, index) => ({
        name: `Site ${index + 1} - ${faker.commerce.department()}`,
        etp: faker.number.int({ min: 1, max: 100 }),
        ca: Math.round(faker.number.float({ min: 100_000, max: 1_000_000_000 })) / 100,
        organizationId: organization.id,
      }))
    }),
  })

  if (cncRecord) {
    const cutOrganizationIds = organizationVersionsCUT.map((orgVersion) => orgVersion.organizationId)
    const cutSites = sites.filter((site) => cutOrganizationIds.includes(site.organizationId))

    await Promise.all(
      cutSites.map((site) =>
        prisma.site.update({
          where: { id: site.id },
          data: { cncId: cncRecord.id },
        }),
      ),
    )
  }

  const clicksonOrganizationIds = organizationVersionsClickson.map((orgVersion) => orgVersion.organizationId)
  const clicksonSite = sites.find((site) => clicksonOrganizationIds.includes(site.organizationId))
  if (clicksonSite) {
    await prisma.site.update({
      where: { id: clicksonSite.id },
      data: {
        establishmentId: '0922798S',
        name: 'Ecole secondaire privée  international scolaire - Open Sky International',
        establishmentYear: '2017',
      },
    })
  }

  const levels = Object.keys(Level)
  const usersWithAccounts = await Promise.all([
    ...Object.keys(Role).flatMap((role) => [
      ...Array.from({ length: 3 }).map(async (_, index) => {
        const user = await prisma.user.create({
          data: {
            email: `bc-${role.toLocaleLowerCase()}-${index}@yopmail.com`,
            firstName: faker.person.firstName(),
            lastName: faker.person.lastName(),
            password: await signPassword(`password-${index}`),
            level: levels[levels.length - 1 - (index % levels.length)] as Level, // on veut que les bc 0 soient en Advanced pour les tests
          },
        })
        const account = await prisma.account.create({
          data: {
            organizationVersionId: regularOrganizationVersions[index % regularOrganizationVersions.length].id,
            role: role as Role,
            userId: user.id,
            environment: Environment.BC,
            status: UserStatus.ACTIVE,
          },
        })

        if (!account.organizationVersionId) {
          return { user, accounts: [{ account, organizationVersion: { organizationId: null } }] }
        }
        const organizationVersion = await prisma.organizationVersion.findFirst({
          where: { id: account.organizationVersionId },
        })
        if (!organizationVersion) {
          return { user, accounts: [{ account, organizationVersion: { organizationId: null } }] }
        }
        return { user, accounts: [{ account, organizationVersion }] }
      }),
      ...Array.from({ length: 3 }).map(async (_, index) => {
        const user = await prisma.user.create({
          data: {
            email: `bc-cr-${role.toLocaleLowerCase()}-${index}@yopmail.com`,
            firstName: faker.person.firstName(),
            lastName: faker.person.lastName(),
            password: await signPassword(`password-${index}`),
            level: levels[index % levels.length] as Level,
          },
        })
        const account = await prisma.account.create({
          data: {
            organizationVersionId: crOrganizationVersions[index % crOrganizationVersions.length].id,
            role: role as Role,
            userId: user.id,
            environment: Environment.BC,
            status: UserStatus.ACTIVE,
          },
        })
        if (!account.organizationVersionId) {
          return { user, accounts: [{ account, organizationVersion: { organizationId: null } }] }
        }
        const organizationVersion = await prisma.organizationVersion.findFirst({
          where: { id: account.organizationVersionId },
        })
        if (!organizationVersion) {
          return { user, accounts: [{ account, organizationVersion: { organizationId: null } }] }
        }
        return { user, accounts: [{ account, organizationVersion }] }
      }),
    ]),
    ...Array.from({ length: 3 }).map(async (_, index) => {
      const user = await prisma.user.create({
        data: {
          email: `bc-new-${index}@yopmail.com`,
          firstName: faker.person.firstName(),
          lastName: faker.person.lastName(),
          password: await signPassword(`password-${index}`),
          level: levels[index % levels.length] as Level,
        },
      })
      const account = await prisma.account.create({
        data: {
          organizationVersionId: regularOrganizationVersions[index % regularOrganizationVersions.length].id,
          role: Role.COLLABORATOR,
          userId: user.id,
          environment: Environment.BC,
          status: UserStatus.IMPORTED,
        },
      })
      if (!account.organizationVersionId) {
        return { user, accounts: [{ account, organizationVersion: { organizationId: null } }] }
      }
      const organizationVersion = await prisma.organizationVersion.findFirst({
        where: { id: account.organizationVersionId },
      })
      if (!organizationVersion) {
        return { user, accounts: [{ account, organizationVersion: { organizationId: null } }] }
      }
      return { user, accounts: [{ account, organizationVersion }] }
    }),
    ...Object.keys(Role).flatMap((role) => [
      ...Object.keys(BCEnvironment).flatMap((environment) => [
        ...Array.from({ length: 2 }).map(async (_, index) => {
          const user = await prisma.user.create({
            data: {
              email: `${environment.toLocaleLowerCase()}-env-${role.toLocaleLowerCase()}-${index}@yopmail.com`,
              firstName: faker.person.firstName(),
              lastName: faker.person.lastName(),
              password: await signPassword(`password-${index}`),
              level: levels[index % levels.length] as Level,
            },
          })

          const organizationVersionArray = environmentOrganizationVersions[environment as BCEnvironment]
          const account = await prisma.account.create({
            data: {
              organizationVersionId: organizationVersionArray[index % organizationVersionArray.length].id,
              role: getRolesFromEnvironment(environment as Environment, role as Role),
              userId: user.id,
              environment: environment as Environment,
              status: UserStatus.ACTIVE,
            },
          })
          if (!account.organizationVersionId) {
            return { user, accounts: [{ account, organizationVersion: { organizationId: null } }] }
          }
          const organizationVersion = await prisma.organizationVersion.findFirst({
            where: { id: account.organizationVersionId },
          })
          if (!organizationVersion) {
            return { user, accounts: [{ account, organizationVersion: { organizationId: null } }] }
          }
          return { user, accounts: [{ account, organizationVersion }] }
        }),
      ]),
      ...Array.from({ length: 2 }).map(async (_, index) => {
        const user = await prisma.user.create({
          data: {
            email: `all-env-${role.toLocaleLowerCase()}-${index}@yopmail.com`,
            firstName: faker.person.firstName(),
            lastName: faker.person.lastName(),
            password: await signPassword(`password-${index}`),
            level: levels[index % levels.length] as Level,
          },
        })
        const accountsData = [
          {
            organizationVersionId: regularOrganizationVersions[index % regularOrganizationVersions.length].id,
            role: role as Role,
            userId: user.id,
            environment: Environment.BC,
            status: UserStatus.ACTIVE,
          },
          {
            organizationVersionId: organizationVersionsCUT[index % organizationVersionsCUT.length].id,
            role: getEnvRoleFromBase(role as Role),
            userId: user.id,
            environment: Environment.CUT,
            status: UserStatus.ACTIVE,
          },
          {
            organizationVersionId: organizationVersionsTILT[index % organizationVersionsTILT.length].id,
            role: role as Role,
            userId: user.id,
            environment: Environment.TILT,
            status: UserStatus.ACTIVE,
          },
          {
            organizationVersionId: organizationVersionsClickson[index % organizationVersionsClickson.length].id,
            role: getClicksonRoleFromBase(role as Role),
            userId: user.id,
            environment: Environment.CLICKSON,
            status: UserStatus.ACTIVE,
          },
        ]
        const accounts = await prisma.account.createManyAndReturn({
          data: accountsData,
        })

        const organizationVersions = await prisma.organizationVersion.findMany({
          where: {
            id: {
              in: accounts.map((account) => account.organizationVersionId).filter((id): id is string => id !== null),
            },
          },
        })

        const accountsAndOrganizationVersions = accounts.map((account) => {
          const organizationVersion = organizationVersions.find((org) => org.id === account.organizationVersionId)
          if (!organizationVersion) {
            return { account, organizationVersion: { organizationId: null } }
          }
          return { account, organizationVersion }
        })
        return { user, accounts: accountsAndOrganizationVersions }
      }),
      // all-env-cr (if possible)
      ...Array.from({ length: 2 }).map(async (_, index) => {
        const user = await prisma.user.create({
          data: {
            email: `all-env-cr-${role.toLocaleLowerCase()}-${index}@yopmail.com`,
            firstName: faker.person.firstName(),
            lastName: faker.person.lastName(),
            password: await signPassword(`password-${index}`),
            level: levels[index % levels.length] as Level,
          },
        })
        const accountsData = [
          {
            organizationVersionId: crOrganizationVersions[index % crOrganizationVersions.length].id,
            role: role as Role,
            userId: user.id,
            environment: Environment.BC,
            status: UserStatus.ACTIVE,
          },
          {
            organizationVersionId: organizationVersionsCUT[index % organizationVersionsCUT.length].id,
            role: getEnvRoleFromBase(role as Role),
            userId: user.id,
            environment: Environment.CUT,
            status: UserStatus.ACTIVE,
          },
          {
            organizationVersionId: crTiltOrganizationVersions[index % crTiltOrganizationVersions.length].id,
            role: role as Role,
            userId: user.id,
            environment: Environment.TILT,
            status: UserStatus.ACTIVE,
          },
        ]
        const accounts = await prisma.account.createManyAndReturn({
          data: accountsData,
        })

        const organizationVersions = await prisma.organizationVersion.findMany({
          where: {
            id: {
              in: accounts.map((account) => account.organizationVersionId).filter((id): id is string => id !== null),
            },
          },
        })

        const accountsAndOrganizationVersions = accounts.map((account) => {
          const organizationVersion = organizationVersions.find((org) => org.id === account.organizationVersionId)
          if (!organizationVersion) {
            return { account, organizationVersion: { organizationId: null } }
          }
          return { account, organizationVersion }
        })
        return { user, accounts: accountsAndOrganizationVersions }
      }),
    ]),
  ])

  const [contributor] = await Promise.all([
    prisma.account.create({
      data: {
        organizationVersionId: organizationVersions[0].id,
        role: Role.COLLABORATOR,
        environment: Environment.BC,
        status: UserStatus.ACTIVE,
        userId: (
          await prisma.user.create({
            data: {
              email: 'bc-contributor@yopmail.com',
              firstName: faker.person.firstName(),
              lastName: faker.person.lastName(),
              password: await signPassword('password'),
              level: Level.Initial,
            },
          })
        ).id,
      },
    }),
    prisma.account.create({
      data: {
        organizationVersionId: regularOrganizationVersions[1].id,
        role: Role.DEFAULT,
        environment: Environment.BC,
        status: UserStatus.ACTIVE,
        userId: (
          await prisma.user.create({
            data: {
              email: 'untrained@yopmail.com',
              firstName: faker.person.firstName(),
              lastName: faker.person.lastName(),
              password: await signPassword('password'),
            },
          })
        ).id,
      },
    }),
  ])

  await Promise.all(
    [Role.GESTIONNAIRE, Role.DEFAULT].map(async (role) => {
      return prisma.account.create({
        data: {
          organizationVersionId: regularTiltOrganizationVersions[0].id,
          role,
          environment: Environment.TILT,
          status: UserStatus.ACTIVE,
          userId: (
            await prisma.user.create({
              data: {
                email: `tilt-env-untrained-${role.toLowerCase()}-0@yopmail.com`,
                firstName: faker.person.firstName(),
                lastName: faker.person.lastName(),
                password: await signPassword('password-0'),
              },
            })
          ).id,
        },
      })
    }),
  )

  await prisma.user
    .create({
      data: {
        email: 'imported@yopmail.com',
        firstName: 'User',
        lastName: 'Imported',
        level: Level.Initial,
      },
    })
    .then(async (user) => {
      await prisma.account.create({
        data: {
          environment: Environment.BC,
          organizationVersionId: regularOrganizationVersions[0].id,
          role: Role.COLLABORATOR,
          userId: user.id,
          status: UserStatus.IMPORTED,
        },
      })
    })

  const activeAccounts = await prisma.account.findMany({
    where: { status: UserStatus.ACTIVE },
    select: { id: true, environment: true },
  })
  await prisma.userCheckedStep.createMany({
    data: activeAccounts
      .filter((account) => environmentsWithChecklist.includes(account.environment))
      .map((account) => ({ accountId: account.id, step: UserChecklist.CreateAccount })),
  })

  const subPosts = Object.keys(SubPost)
  const creator = faker.helpers.arrayElement(
    usersWithAccounts.filter((userWithAccount) => userWithAccount.accounts[0].account.status === UserStatus.ACTIVE),
  )
  const studies = await Promise.all(
    Array.from({ length: 20 }).map(() => {
      const organizationVersionSites = sites.filter(
        (site) => site.organizationId === creator.accounts[0].organizationVersion.organizationId,
      )
      return prisma.study.create({
        include: { sites: true },
        data: {
          createdById: creator.accounts[0].account.id,
          startDate: new Date(),
          endDate: faker.date.future(),
          isPublic: faker.datatype.boolean(),
          level: faker.helpers.arrayElement(
            getAllowedLevels(creator.user.level, creator.accounts[0].account.environment),
          ),
          name: faker.lorem.words({ min: 2, max: 5 }),
          organizationVersionId: creator.accounts[0].account.organizationVersionId as string,
          sites: {
            createMany: {
              data: faker.helpers
                .arrayElements(organizationVersionSites, { min: 1, max: organizationVersionSites.length })
                .map((site) => ({
                  siteId: site.id,
                  etp: faker.helpers.maybe(() => faker.number.int({ min: 1, max: 100 })) || site.etp,
                  ca:
                    faker.helpers.maybe(
                      () => Math.round(faker.number.float({ min: 100_000, max: 1_000_000_000 })) / 100,
                    ) || site.ca,
                })),
            },
          },
          allowedUsers: {
            create: { role: StudyRole.Validator, accountId: creator.accounts[0].account.id },
          },
        },
      })
    }),
  )

  await Promise.all(
    regularTiltOrganizationVersions.map(async (organizationVersion) => {
      const organizationVersionSites = sites.filter(
        (site) => site.organizationId === organizationVersion.organizationId,
      )
      const tiltAccount = usersWithAccounts.find((userWithAccount) =>
        userWithAccount.accounts.some(
          (account) =>
            account.organizationVersion.organizationId === organizationVersion.organizationId &&
            account.account.environment === Environment.TILT &&
            account.account.status === UserStatus.ACTIVE,
        ),
      )
      if (!tiltAccount) {
        return
      }
      await prisma.study.create({
        include: { sites: true },
        data: {
          createdById: tiltAccount.accounts[0].account.id,
          startDate: new Date(),
          endDate: faker.date.future(),
          isPublic: true,
          level: Level.Initial,
          name: faker.lorem.words({ min: 2, max: 5 }),
          organizationVersionId: organizationVersion.id,
          simplified: true,
          sites: {
            createMany: {
              data: organizationVersionSites.map((site) => ({
                siteId: site.id,
                etp: 10,
                ca: 10,
              })),
            },
          },
          ...(DefaultStudyTags[Environment.TILT]?.length
            ? {
                tagFamilies: {
                  create: (DefaultStudyTags[Environment.TILT] ?? []).map((familyTag) => ({
                    name: familyTag.name,
                    tags: {
                      create: familyTag.tags.map((tag) => ({
                        name: tag.name,
                        color: tag.color,
                      })),
                    },
                  })),
                },
              }
            : {}),
        },
      })
    }),
  )

  const validatorWithAccount = usersWithAccounts.find(
    (userWithAccount) => userWithAccount.user.email === 'bc-collaborator-0@yopmail.com',
  ) as userAndAccountsAndOrganizationVersion
  const readerWithAccount = usersWithAccounts.find(
    (userWithAccount) => userWithAccount.user.email === 'bc-collaborator-1@yopmail.com',
  ) as userAndAccountsAndOrganizationVersion
  const editorWithAccount = usersWithAccounts.find(
    (userWithAccount) => userWithAccount.user.email === 'bc-gestionnaire-0@yopmail.com',
  ) as userAndAccountsAndOrganizationVersion

  if (!validatorWithAccount.accounts[0].account.organizationVersionId) {
    return null
  }
  const validatorOrganizationVersion = await prisma.organizationVersion.findFirst({
    where: { id: validatorWithAccount.accounts[0].account.organizationVersionId },
  })
  if (!validatorOrganizationVersion) {
    return null
  }
  const organizationVersionSites = sites.filter(
    (site) => site.organizationId === validatorOrganizationVersion.organizationId,
  )

  // e2e emission factor
  await prisma.emissionFactor.create({
    data: {
      importedFrom: Import.Manual,
      status: EmissionFactorStatus.Valid,
      totalCo2: 81,
      geographicRepresentativeness: 5,
      completeness: 5,
      reliability: 5,
      technicalRepresentativeness: 5,
      temporalRepresentativeness: 5,
      importedId: '4',
      unit: Unit.GWH,
      isMonetary: false,
      source: 'Magic',
      base: EmissionFactorBase.LocationBased,
      subPosts: [SubPost.Electricite],
      organizationId: validatorWithAccount.accounts[0].organizationVersion.organizationId,
      emissionFactorParts: {
        create: [
          {
            co2f: 1,
            ch4f: 2,
            ch4b: 3,
            n2o: 4,
            co2b: 5,
            sf6: 6,
            hfc: 7,
            pfc: 8,
            otherGES: 9,
            type: 'Amont',
            totalCo2: 45,
            createdAt: new Date('2025-01-01 07:00:00.00'),
            metaData: {
              create: {
                language: 'fr',
                title: 'My first part',
              },
            },
          },
          {
            co2f: 2,
            ch4f: 3,
            ch4b: 4,
            n2o: 5,
            co2b: 6,
            sf6: 7,
            hfc: 8,
            pfc: 9,
            otherGES: 10,
            type: 'Combustion',
            totalCo2: 54,
            createdAt: new Date('2025-01-01 08:00:00.00'),
            metaData: {
              create: {
                language: 'fr',
                title: 'My second part',
              },
            },
          },
        ],
      },
      metaData: {
        create: {
          language: 'fr',
          title: 'My FE to edit',
        },
      },
    },
  })

  studies.push(
    await prisma.study.create({
      include: { sites: true },
      data: {
        id: '88c93e88-7c80-4be4-905b-f0bbd2ccc779',
        createdById: validatorWithAccount.accounts[0].account.id,
        startDate: new Date(),
        endDate: faker.date.future(),
        isPublic: false,
        level: faker.helpers.enumValue(Level),
        name: faker.lorem.words({ min: 2, max: 5 }),
        organizationVersionId: validatorWithAccount.accounts[0].account.organizationVersionId as string,
        sites: {
          createMany: {
            data: faker.helpers
              .arrayElements(organizationVersionSites, { min: 1, max: organizationVersionSites.length })
              .map((site) => ({
                siteId: site.id,
                etp: faker.helpers.maybe(() => faker.number.int({ min: 1, max: 100 })) || site.etp,
                ca:
                  faker.helpers.maybe(
                    () => Math.round(faker.number.float({ min: 100_000, max: 1_000_000_000 })) / 100,
                  ) || site.ca,
              })),
          },
        },
        allowedUsers: {
          createMany: {
            data: [
              { role: StudyRole.Validator, accountId: validatorWithAccount.accounts[0].account.id },
              { role: StudyRole.Reader, accountId: readerWithAccount.accounts[0].account.id },
              { role: StudyRole.Editor, accountId: editorWithAccount.accounts[0].account.id },
            ],
          },
        },
        contributors: {
          create: { accountId: contributor.id, subPost: SubPost.MetauxPlastiquesEtVerre },
        },
      },
    }),
  )

  studies.push(
    await prisma.study.create({
      include: { sites: true },
      data: {
        id: '88c93e88-7c80-4be4-905b-f0bbd2ccc840',
        createdById: validatorWithAccount.accounts[0].account.id,
        startDate: new Date(),
        endDate: faker.date.future(),
        isPublic: false,
        level: Level.Initial,
        name: 'Study to delete',
        organizationVersionId: validatorWithAccount.accounts[0].account.organizationVersionId as string,
        sites: {
          createMany: {
            data: faker.helpers
              .arrayElements(organizationVersionSites, { min: 1, max: organizationVersionSites.length })
              .map((site) => ({
                siteId: site.id,
                etp: faker.helpers.maybe(() => faker.number.int({ min: 1, max: 100 })) || site.etp,
                ca:
                  faker.helpers.maybe(
                    () => Math.round(faker.number.float({ min: 100_000, max: 1_000_000_000 })) / 100,
                  ) || site.ca,
              })),
          },
        },
        allowedUsers: {
          createMany: {
            data: [{ role: StudyRole.Validator, accountId: validatorWithAccount.accounts[0].account.id }],
          },
        },
      },
    }),
  )

  const courseEnvironments = [Environment.COURSE_BC]

  if (courseEnvironments.length > 9) {
    throw new Error('Too many course environments defined needs to change seeds to handle ids')
  }

  for (let i = 0; i < courseEnvironments.length; i++) {
    const courseEnv = courseEnvironments[i]
    const courseAdminWithAccount = usersWithAccounts.find(
      (userWithAccount) => userWithAccount.user.email === `${courseEnv.toLowerCase()}-env-admin-0@yopmail.com`,
    ) as userAndAccountsAndOrganizationVersion
    const courseDefaultWithAccount = usersWithAccounts.find(
      (userWithAccount) => userWithAccount.user.email === `${courseEnv.toLowerCase()}-env-default-0@yopmail.com`,
    ) as userAndAccountsAndOrganizationVersion
    const courseAdminAccount = courseAdminWithAccount.accounts[0].account
    const courseOrganizationVersionId = courseAdminAccount.organizationVersionId

    if (!courseOrganizationVersionId || !courseDefaultWithAccount?.accounts[0]) {
      throw new Error('Course test accounts must belong to an organization version')
    }

    const courseProfessorOrganizationVersionId = environmentOrganizationVersions[courseEnv][1].id
    const otherCourseProfessorOrganizationVersionId = environmentOrganizationVersions[courseEnv][2].id

    await prisma.user.create({
      data: {
        email: `${courseEnv.toLowerCase()}-env-admin-2@yopmail.com`,
        firstName: faker.person.firstName(),
        lastName: faker.person.lastName(),
        password: await signPassword('password-2'),
        level: Level.Advanced,
        accounts: {
          create: {
            organizationVersionId: otherCourseProfessorOrganizationVersionId,
            role: Role.ADMIN,
            environment: courseEnv,
            status: UserStatus.ACTIVE,
          },
        },
      },
    })

    const courseSession = await prisma.courseSession.create({
      data: {
        name: `Course test session ${courseEnv}`,
        type: CourseSessionType.INITIAL,
        environment: courseEnv,
        professorOrganization: { connect: { id: courseProfessorOrganizationVersionId } },
        code: `course-test-${i}`,
        startDate: faker.date.past(),
        endDate: faker.date.future(),
        courseOrganism: {
          create: {
            name: `Course test organism ${courseEnv}`,
            contactEmail: 'course-organism-abc@yopmail.com',
            ftpPath: `ifc`,
          },
        },
        traineeOrganizations: {
          create: {
            organizationVersionId: courseOrganizationVersionId,
            courseStatus: CourseSessionTraineeOrganizationStatus.ACTIVE,
          },
        },
      },
    })

    await prisma.courseSession.createMany({
      data: [
        {
          name: `Course second test session ${courseEnv}`,
          type: CourseSessionType.INITIAL,
          environment: courseEnv,
          code: `course-second-test-${i}`,
          startDate: faker.date.past(),
          endDate: faker.date.future(),
          courseOrganismId: courseSession.courseOrganismId,
          professorOrganizationVersionId: courseProfessorOrganizationVersionId,
        },
        {
          name: `Course other professor session ${courseEnv}`,
          type: CourseSessionType.INITIAL,
          environment: courseEnv,
          code: `course-other-professor-test-${i}`,
          startDate: faker.date.past(),
          endDate: faker.date.future(),
          courseOrganismId: courseSession.courseOrganismId,
          professorOrganizationVersionId: otherCourseProfessorOrganizationVersionId,
        },
      ],
    })

    await prisma.account.update({
      where: { id: courseDefaultWithAccount.accounts[0].account.id },
      data: { organizationVersionId: courseOrganizationVersionId },
    })

    const courseOrganizationSites = sites.filter(
      (site) => site.organizationId === courseAdminWithAccount.accounts[0].organizationVersion.organizationId,
    )

    studies.push(
      await prisma.study.create({
        include: { sites: true },
        data: {
          id: `88c93e88-7c80-4be4-905b-f0bbd2ccd95${i}`,
          createdById: courseAdminAccount.id,
          startDate: new Date(),
          endDate: faker.date.future(),
          isPublic: false,
          level: Level.Initial,
          name: `course study source ${courseEnv.toLowerCase()}`,
          courseSessionType: CourseSessionType.INITIAL,
          organizationVersionId: courseOrganizationVersionId,
          sites: {
            createMany: {
              data: faker.helpers
                .arrayElements(courseOrganizationSites, { min: 1, max: courseOrganizationSites.length })
                .map((site) => ({ siteId: site.id, etp: site.etp, ca: site.ca })),
            },
          },
          allowedUsers: {
            createMany: {
              data: [{ role: StudyRole.Validator, accountId: courseAdminAccount.id }],
            },
          },
        },
      }),
    )

    studies.push(
      await prisma.study.create({
        include: { sites: true },
        data: {
          id: `88c93e88-7c80-4be4-905b-f0bbd2ccz8${i}2`,
          createdById: courseAdminAccount.id,
          startDate: new Date(),
          endDate: faker.date.future(),
          isPublic: false,
          level: Level.Initial,
          name: `course study to delete ${courseEnv.toLowerCase()}`,
          courseSessionType: CourseSessionType.INITIAL,
          organizationVersionId: courseOrganizationVersionId,
          sites: {
            createMany: {
              data: faker.helpers
                .arrayElements(courseOrganizationSites, { min: 1, max: courseOrganizationSites.length })
                .map((site) => ({ siteId: site.id, etp: site.etp, ca: site.ca })),
            },
          },
          allowedUsers: {
            createMany: {
              data: [{ role: StudyRole.Validator, accountId: courseAdminAccount.id }],
            },
          },
        },
      }),
    )
  }

  await Promise.all(
    studies.map(async (study) => {
      const organizationVersion = await prisma.organizationVersion.findFirst({
        where: { id: study.organizationVersionId },
      })

      if (!organizationVersion) {
        throw Error(`Organization version not found for study ${study.id}`)
      }

      const validSubPosts = getValidSubPostsForEnvironment(organizationVersion.environment)

      return prisma.studyEmissionSource.createMany({
        data: faker.helpers
          .arrayElements(Array.from(validSubPosts), { min: 1, max: subPosts.length })
          .flatMap((subPost) => {
            // Keep this study clean for e2e tests to prevent flakiness
            if (
              ['88c93e88-7c80-4be4-905b-f0bbd2ccc779', '88c93e88-7c80-4be4-905b-f0bbd2ccc841'].includes(study.id) &&
              subPost === SubPost.MetauxPlastiquesEtVerre
            ) {
              return []
            }

            return Array.from({ length: Math.ceil(Math.random() * 20) }).map(() => ({
              studyId: study.id,
              name: faker.lorem.words({ min: 2, max: 5 }),
              subPost: subPost as SubPost,
              studySiteId: faker.helpers.arrayElement(study.sites).id,
            }))
          }),
      })
    }),
  )

  await createRealStudy(prisma, validatorWithAccount.accounts[0].account)
}

const actualities = async () => {
  await prisma.actuality.deleteMany()
  await prisma.actuality.createMany({ data: ACTUALITIES })
}

const seedSecten = async () => {
  await prisma.$transaction(async (transaction) => {
    const versionResult = await getSectenVersion(transaction, 2024)
    await updateSectenVersion(transaction, versionResult.id, SECTEN_SEED_DATA)
  })
}

const main = async () => {
  await Promise.all([
    actualities(),
    users(),
    reCreateBegesRules(prismaClient),
    reCreateGHGPRules(prismaClient),
    seedSecten(),
  ])
}

program.name('seed database').description('Clear and seed the database').version('1.0.0').parse(process.argv)

if (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') {
  main()
    .then(async () => {
      await prisma.$disconnect()
    })
    .catch(async (e) => {
      console.error(e)
      await prisma.$disconnect()
      process.exit(1)
    })
}
