import { Environment, type Account, type User } from '@abc-transitionbascarbone/common/db'

export type AccountWithUser = Account & {
  user: Omit<User, 'password' | 'resetToken'>
  organizationVersion: { organizationId: string; environment: Environment } | null
}
