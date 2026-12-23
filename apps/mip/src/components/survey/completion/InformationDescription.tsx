import { customRich, getExternalLinkTag } from '@abc-transitionbascarbone/common/utils/customRich'
import { Link, Typography } from '@mui/material'
import { createTranslator, useLocale } from 'next-intl'
import type { ReactNode } from 'react'
import styles from '../SurveyCompletion.module.css'

const LINK_TAG = /<link>([\s\S]*?)<\/link>/g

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
  liens: string[] | undefined,
  ruleKey: string,
  locale: string,
) => {
  const links = liens ?? []
  if (
    (description.match(LINK_TAG)?.length ?? 0) !== links.length ||
    (description.match(/<link>/g)?.length ?? 0) !== links.length
  ) {
    reportError(ruleKey, 'link count does not match the description')
    return description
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
  let index = 0
  return customRich(t, 'description', {
    link: (children: ReactNode) => {
      const url = links[index++]
      if (!isHttpUrl(url)) {
        reportError(ruleKey, `invalid URL for link ${index}`)
        return children
      }
      return getExternalLinkTag(url, Link)(children)
    },
    mipOpenBrace: '{',
    mipCloseBrace: '}',
  })
}

interface Props {
  description: string
  liens?: string[]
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
