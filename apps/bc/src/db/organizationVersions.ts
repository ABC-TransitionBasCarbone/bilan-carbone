import { prismaClient } from '@abc-transitionbascarbone/common/db/client'
import { OrganizationVersionCourseAccessSelect } from './organization.select'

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
