import { MipAccount as PrismaMipAccount, User as PrismaUser } from '@abc-transitionbascarbone/common/db'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import 'next-auth'

declare module 'next-auth' {
  interface Session {
    user: UserSession
  }

  interface UserSession
    extends
      Pick<PrismaMipAccount, 'id' | 'userId' | 'role' | 'organizationVersionMipId'>,
      Pick<PrismaUser, 'firstName' | 'lastName'> {
    email: PrismaUser['email']
    accountMipId: string
    organizationId: string | null
    environment: Environment.MIP
  }

  interface User extends DefaultUser {
    userId?: string
    accountMipId?: string
  }
}
