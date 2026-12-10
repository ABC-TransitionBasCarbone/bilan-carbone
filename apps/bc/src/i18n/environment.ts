'use server'

import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { cookies as getCookies } from 'next/headers'

const COOKIE_NAME = 'ENVIRONMENT'

export const getEnvironment = async (): Promise<Environment> => {
  const cookies = await getCookies()
  return (cookies.get(COOKIE_NAME)?.value as Environment) || Environment.BC
}

export const switchEnvironment = async (value: Environment) => {
  const cookies = await getCookies()
  if (cookies.get(COOKIE_NAME)?.value !== value) {
    cookies.set(COOKIE_NAME, value)
  }
}
