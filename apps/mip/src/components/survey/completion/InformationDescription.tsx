import type { InformationLinks } from '@/lib/publicodes/mip-rules'
import { customRich, getCustomRichTags } from '@abc-transitionbascarbone/common/utils/customRich'
import { Link, Typography } from '@mui/material'
import { createTranslator, useLocale } from 'next-intl'
import type { ReactNode } from 'react'
import styles from '../SurveyCompletion.module.css'

const TAG_NAME = /^[a-zA-Z][a-zA-Z0-9_-]*$/

const reportError = (ruleKey: string, reason: string) =>
  console.error('InformationDescription: invalid model content', { ruleKey, reason })

const isHttpUrl = (value: unknown): value is string => {
  if (typeof value !== 'string' || /\s/.test(value)) {
    return false
  }
  try {
    const protocol = new URL(value).protocol
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

export const formatInformationDescription = (
  description: string,
  liens: InformationLinks | undefined,
  ruleKey: string,
  locale: string,
) => {
  const translator = createTranslator({
    locale,
    messages: { description: '' },
  })
  const reservedTags = new Set([...Object.keys(getCustomRichTags(translator)), 'mipOpenBrace', 'mipCloseBrace'])
  const linkTags: Record<string, (children: ReactNode) => ReactNode> = Object.create(null)

  for (const [name, url] of Object.entries(liens ?? {})) {
    if (!TAG_NAME.test(name) || reservedTags.has(name)) {
      reportError(ruleKey, `invalid or reserved link tag: ${name}`)
      return description
    }
    if (!isHttpUrl(url)) {
      reportError(ruleKey, `invalid URL for link tag: ${name}`)
      linkTags[name] = (children) => children
      continue
    }
    linkTags[name] = (children) => (
      <Link href={url} target="_blank" rel="noreferrer noopener">
        {children}
      </Link>
    )
  }

  const message = description.replace(/['{}]/g, (character) =>
    character === "'" ? "''" : character === '{' ? '{mipOpenBrace}' : '{mipCloseBrace}',
  )

  const t = createTranslator({
    locale,
    messages: { description: message },
    onError: (error) => reportError(ruleKey, error.message),
    getMessageFallback: () => description,
  })
  return customRich(t, 'description', { ...linkTags, mipOpenBrace: '{', mipCloseBrace: '}' })
}

interface Props {
  description: string
  liens?: InformationLinks
  ruleKey: string
}

const InformationDescription = ({ description, liens, ruleKey }: Props) => {
  const locale = useLocale()
  if (!description) {
    return null
  }

  return (
    <Typography component="div" className={styles.informationDescription}>
      {formatInformationDescription(description, liens, ruleKey, locale)}
    </Typography>
  )
}

export default InformationDescription
