import { signPassword } from '../../../utils/auth'
import type { PrismaClient } from '../../src'
import { Level } from '../../src/enums'

export const DELETE_USER_EMAIL = 'delete-user-test@yopmail.com'
export const DELETE_USER_SUCCESSOR_EMAIL = 'delete-user-successor@yopmail.com'
export const DELETE_USER_ORGANIZATION_ID = '8a070000-0000-4000-8000-000000000001'

export const createDeleteUserIdentity = async (prisma: PrismaClient) => {
  const password = await signPassword('password-0')
  const organization = await prisma.organization.upsert({
    where: { id: DELETE_USER_ORGANIZATION_ID },
    create: { id: DELETE_USER_ORGANIZATION_ID, name: 'Test suppression utilisateur' },
    update: {},
  })
  const user = await prisma.user.upsert({
    where: { email: DELETE_USER_EMAIL },
    create: { email: DELETE_USER_EMAIL, firstName: 'Suppression', lastName: 'Test', level: Level.Advanced, password },
    update: {},
  })
  const successor = await prisma.user.upsert({
    where: { email: DELETE_USER_SUCCESSOR_EMAIL },
    create: {
      email: DELETE_USER_SUCCESSOR_EMAIL,
      firstName: 'Repreneur',
      lastName: 'Test',
      level: Level.Advanced,
      password,
    },
    update: {},
  })

  return { organization, user, successor }
}
