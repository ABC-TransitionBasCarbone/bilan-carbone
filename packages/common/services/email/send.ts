import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { getEnvVar } from '@abc-transitionbascarbone/common/utils/environment'
import ejs from 'ejs'
import fs from 'fs'
import { getTranslations } from 'next-intl/server'
import path from 'path'
import { getTransporter } from './transposter'

export const assertEmailAccepted = (result: unknown) => {
  if (
    typeof result === 'object' &&
    result !== null &&
    'rejected' in result &&
    Array.isArray(result.rejected) &&
    result.rejected.length > 0
  ) {
    throw new Error('Email rejected for one or more recipients')
  }
}

/**
 * Renders EJS email template to an HTML string,
 * This method load template by environment folder (BC/, CUT/, …), if not find env folder search in common/
 *
 * @param params.file - Template filename without extension `.ejs`.
 * @param params.env - Environment name used to locate template folder.
 * @param params.data - Optional data object to inject EJS template.
 * @returns Prosmise that resolves rendered HTML string.
 */
const getHtml = async ({ file, env, data }: { file: string; env: Environment; data?: ejs.Data }) => {
  const basePath = path.join(process.cwd(), '..', '..', 'packages', 'common', 'services', 'email', 'views')
  const customPath = path.join(basePath, env, `${file}.ejs`)
  const fallbackPath = path.join(basePath, 'common', `${file}.ejs`)
  const templatePath = fs.existsSync(customPath) ? customPath : fallbackPath
  return ejs.renderFile(templatePath, data)
}

/**
 * Sends email using environment configuration.
 *
 * @param env - To determine email configuration.
 * @param to - List of recipient addresses.
 * @param subject - Subject line of the email.
 * @param template - Name of email template to render (without extension).
 * @param templateData - Data to inject in EJS template.
 * @returns Promise that resolves when the email is sent.
 */
export const sendEmail = async (
  env: Environment,
  to: string[],
  subject: string,
  template: string,
  templateData: Record<string, unknown>,
) => {
  if (to.length === 0) {
    throw new Error('No recipient')
  }

  const faq = await getEnvVar('FAQ_LINK', env)
  const support = await getEnvVar('SUPPORT_EMAIL', env)
  const from = await getEnvVar('MAIL_USER', env)

  const t = await getTranslations('email.body')

  const data = {
    ...templateData,
    faq,
    support,
    t_hello: t('hello'),
    t_thisLink: t('thisLink'),
    t_goodDay: t('goodDay'),
    t_regards: t('regards'),
    t_team: t('team'),
    t_faqContent: t('faqContent'),
    t_faqLinkText: t('faqLinkText'),
    t_faqOrEmail: t('faqOrEmail'),
  }

  const transporter = await getTransporter(env)
  const html = await getHtml({ file: template, data, env })
  return transporter.sendMail({
    to: to.join(','),
    from,
    subject,
    html,
    text: html.replace(/<(?:.|\n)*?>/gm, ''),
    headers: {
      'X-Mailjet-TrackOpen': '0',
      'X-Mailjet-TrackClick': '0',
    },
  })
}
