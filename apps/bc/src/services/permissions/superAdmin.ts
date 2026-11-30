import { dbActualizedAuth } from '@/services/auth'
import { Role } from '@abc-transitionbascarbone/common/db/enums'
import { requireSuperAdminUser } from '@abc-transitionbascarbone/common/services/permissions/superAdmin'

export const requireSuperAdmin = async () => {
  const user = (await dbActualizedAuth())?.user
  return requireSuperAdminUser(
    user,
    user?.role === Role.SUPER_ADMIN,
    { userId: user?.id ?? 'anonymous', accountId: user?.accountId },
  )
}
