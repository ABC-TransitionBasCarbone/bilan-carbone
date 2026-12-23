import { customRich, getExternalLinkTag } from '@abc-transitionbascarbone/common/utils/customRich'
import { Link, Typography } from '@mui/material'
import { createTranslator, useLocale } from 'next-intl'
import type { ReactNode } from 'react'
import styles from '../SurveyCompletion.module.css'

const INLINE_LINK_TAG = /<link href="([^"]+)">([\s\S]*?)<\/link>/g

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

export const formatInformationDescription = (description: string, ruleKey: string, locale: string) => {
  const inlineLinks = [...description.matchAll(INLINE_LINK_TAG)]
  const linkCount = description.match(/<link\b/g)?.length ?? 0
  const closingLinkCount = description.match(/<\/link>/g)?.length ?? 0
  if (inlineLinks.length !== linkCount || closingLinkCount !== linkCount) {
    reportError(ruleKey, 'link count does not match the description')
    return description
  }

  const inlineLinkTags: Record<string, (children: ReactNode) => ReactNode> = {}
  let inlineLinkIndex = 0
  const descriptionWithInlineLinks = description.replace(INLINE_LINK_TAG, (_match, href: string, label: string) => {
    const tag = `mipLink${inlineLinkIndex++}`
    inlineLinkTags[tag] = (children) => {
      if (!isHttpUrl(href)) {
        reportError(ruleKey, `invalid URL for ${tag}`)
        return children
      }
      return getExternalLinkTag(href, Link)(children)
    }
    return `<${tag}>${label}</${tag}>`
  })
  const message = descriptionWithInlineLinks.replace(/['{}]/g, (character) =>
    character === "'" ? "''" : character === '{' ? '{mipOpenBrace}' : '{mipCloseBrace}',
  )

  const t = createTranslator({
    locale,
    messages: { description: message },
    onError: (error) => reportError(ruleKey, error.message),
    getMessageFallback: () => description,
  })
  return customRich(t, 'description', {
    ...inlineLinkTags,
    mipOpenBrace: '{',
    mipCloseBrace: '}',
  })
}

interface Props {
  description: string
  ruleKey: string
}

const InformationDescription = ({ description, ruleKey }: Props) => {
  const locale = useLocale()
  if (!description) {
    return null
  }

  return (
    <Typography component="div" className={styles.informationDescription}>
      {formatInformationDescription(description, ruleKey, locale)}
    </Typography>
  )
}

export default InformationDescription
