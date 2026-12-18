'use server'

import fs from 'fs'
import path from 'path'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { Locale, LocaleType } from '@abc-transitionbascarbone/common/i18n/config'
import {
  getEnvironmentHandlingGenericEnvs,
  isCourseEnvironment,
} from '@abc-transitionbascarbone/common/utils/environments'
import { mergeObjects } from '@abc-transitionbascarbone/common/utils/object'

export const getMessages = async (locale: LocaleType, environment?: Environment) => {
  let commonMessages = {}
  let bcMessages = {}

  try {
    commonMessages = (await import(`../../../../packages/common/i18n/translations/${locale}/common.json`)).default
  } catch {
    console.log(`No common translation file for locale: ${locale}, falling back to default`)
    commonMessages = (await import(`../../../../packages/common/i18n/translations/${Locale.EN}/common.json`)).default
  }

  try {
    bcMessages = (await import(`./translations/${locale}/bc.json`)).default
  } catch {
    console.log(`No bc translation file for locale: ${locale}, falling back to default`)
    bcMessages = (await import(`./translations/${Locale.EN}/bc.json`)).default
  }
  const baseMessages = mergeObjects({}, commonMessages, bcMessages)

  if (!environment || environment === Environment.BC) {
    return {
      locale,
      messages: baseMessages,
    }
  }

  const genericEnvironment = getEnvironmentHandlingGenericEnvs(environment)
  let genericMessages = {}

  if (genericEnvironment && genericEnvironment !== environment) {
    const genericEnvLower = genericEnvironment.toLocaleLowerCase()
    const genericFilePath = path.join(process.cwd(), 'src/i18n/translations', `${locale}/${genericEnvLower}.json`)
    if (fs.existsSync(genericFilePath)) {
      genericMessages = JSON.parse(fs.readFileSync(genericFilePath, 'utf-8'))
    }
  }

  const envLower = environment.toLocaleLowerCase()
  const overrideFilePath = path.join(process.cwd(), 'src/i18n/translations', `${locale}/${envLower}.json`)

  let overrideMessages = {}
  if (fs.existsSync(overrideFilePath)) {
    overrideMessages = JSON.parse(fs.readFileSync(overrideFilePath, 'utf-8'))
  } else {
    console.log(`No translation files at: ${overrideFilePath}`)
  }

  let publicodesRules = {}
  try {
    publicodesRules = (
      await import(`../../../../packages/common/i18n/translations/${locale}/publicodes/${envLower}-rules.json`)
    ).default
  } catch {
    console.log(`No publicodes rules translation file for locale: ${locale} and environment: ${environment}`)
  }

  let publicodesLayout = {}
  try {
    publicodesLayout = (
      await import(`../../../../packages/common/i18n/translations/${locale}/publicodes/${envLower}-layout.json`)
    ).default
  } catch {
    console.log(`No publicodes layout translation file for locale: ${locale} and environment: ${environment}`)
  }

  let courseMessages = {}
  if (isCourseEnvironment(environment)) {
    const courseFile = path.join(process.cwd(), 'src/i18n/translations', `${locale}/course_common.json`)
    if (fs.existsSync(courseFile)) {
      courseMessages = JSON.parse(fs.readFileSync(courseFile, 'utf-8'))
    } else {
      console.log(`No translation files at: ${courseFile}`)
    }
  }

  return {
    locale,
    messages: mergeObjects(
      {},
      baseMessages,
      genericMessages,
      overrideMessages,
      publicodesRules,
      publicodesLayout,
      courseMessages,
    ),
  }
}
