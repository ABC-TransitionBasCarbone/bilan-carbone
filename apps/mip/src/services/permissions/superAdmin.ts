import { dbActualizedAuth } from '@/services/auth'
import { RoleMip } from '@abc-transitionbascarbone/common/db/enums'
import { requireSuperAdminUser } from '@abc-transitionbascarbone/common/services/permissions/superAdmin'

export const requireSuperAdmin = async () => {
  const user = (await dbActualizedAuth())?.user
  return requireSuperAdminUser(user, user?.role === RoleMip.SUPER_ADMIN, {
    userId: user?.id ?? 'anonymous',
  })
}
