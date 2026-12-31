import type { Prisma } from '@abc-transitionbascarbone/common/db'
import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { OrganizationVersionCourseAccessSelect } from './organization.select'

export const getProfessorCorrectionClient = (
  professorOrganizationVersionId: string,
  environment: Environment,
  tx: Prisma.TransactionClient = prismaClient,
) =>
  tx.organizationVersion.findFirst({
    where: { parentId: professorOrganizationVersionId, environment },
    select: { id: true, organizationId: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  })

export const getOrganizationVersionsByIds = (organizationVersionIds: string[]) =>
  prismaClient.organizationVersion.findMany({
    where: { id: { in: organizationVersionIds } },
    select: {
      ...OrganizationVersionCourseAccessSelect,
      id: true,
      environment: true,
      parent: { select: { ...OrganizationVersionCourseAccessSelect, id: true, activatedLicence: true } },
      activatedLicence: true,
    },
  })
