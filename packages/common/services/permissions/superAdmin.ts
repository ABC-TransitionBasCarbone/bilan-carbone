import { NOT_AUTHORIZED } from './check'

export const requireSuperAdminUser = async <User extends { id?: string }>(
  user: User | null | undefined,
  isSuperAdmin: boolean,
  logContext: Record<string, unknown>,
): Promise<User> => {
  if (!user || !isSuperAdmin) {
    console.error('requireSuperAdminUser: NOT_AUTHORIZED', logContext)
    throw new Error(NOT_AUTHORIZED)
  }
  return user
}
