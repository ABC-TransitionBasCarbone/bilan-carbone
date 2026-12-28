import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { clearMessageBannerDismissals } from '@abc-transitionbascarbone/common/utils/messageBanner'
import { signIn, signOut, SignOutParams } from 'next-auth/react'

export async function accountHandler(accountId: string) {
  const result = await signIn('credentials', {
    redirect: false,
    accountId,
  })

  if (result && !result.error) {
    clearMessageBannerDismissals()
  }

  return result
}

export const signOutEnv = async <P extends boolean = true>(
  env: Environment = Environment.BC,
  options?: SignOutParams<P>,
): Promise<P extends true ? void : { url: string }> => {
  clearMessageBannerDismissals()
  const result = (await signOut({
    callbackUrl: `/signed-out?env=${env}`,
    ...options,
  })) as P extends true ? void : { url: string }

  return result
}
