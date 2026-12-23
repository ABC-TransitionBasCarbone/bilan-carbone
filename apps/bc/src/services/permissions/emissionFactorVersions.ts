import { isCourseProfessor } from '@/db/courseSession'
import type { Prisma } from '@abc-transitionbascarbone/common/db'
import { Environment, Role } from '@abc-transitionbascarbone/common/db/enums'

export const canAccessAllCourseEmissionFactorVersions = async (
  organizationVersionId: string | null,
  environment: Environment,
  role: Role,
  tx?: Prisma.TransactionClient,
) => role === Role.SUPER_ADMIN || (await isCourseProfessor(organizationVersionId, environment, tx))
