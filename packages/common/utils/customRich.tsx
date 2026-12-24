import { Translations } from '@abc-transitionbascarbone/common'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { getEnvVarClient, hasTranslatedLinks } from '@abc-transitionbascarbone/common/utils/environmentClient'
import { createTranslator, useLocale } from 'next-intl'
import Link from 'next/link'
import { Children, type ElementType, type ReactNode } from 'react'

type CustomRichParams = {
  [key: string]: ((children: ReactNode) => ReactNode) | ReactNode | string | number | undefined
}

type CustomRichOptions = {
  env?: Environment
  locale?: string
  params?: CustomRichParams
  linkTranslations?: Translations
}

type RichTag = (children: ReactNode) => ReactNode

type RichLinkComponent = ElementType<{
  href: string
  target: string
  rel: string
  className?: string
  children?: ReactNode
}>

const renderExternalLink = (
  href: string,
  Component: RichLinkComponent,
  className: string | undefined,
  children: ReactNode,
) =>
  href ? (
    <Component href={href} target="_blank" rel="noreferrer noopener" className={className}>
      {children}
    </Component>
  ) : (
    children
  )

const INLINE_LINK_TAG = /<link href="([^"]*)">([\s\S]*?)<\/link>/g
const INLINE_LINK_HREF_PARAM = /<link href="\{([^{}]+)\}">/g

const isHttpUrl = (value: string) => {
  if (/\s/.test(value)) {
    return false
  }
  try {
    const protocol = new URL(value).protocol
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

const isInternalUrl = (value: string) => value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')

const isMailtoUrl = (value: string) => {
  if (/\s/.test(value)) {
    return false
  }
  try {
    const url = new URL(value)
    return url.protocol === 'mailto:' && /^[^@\s]+@[^@\s]+$/.test(url.pathname)
  } catch {
    return false
  }
}

const hasLinkLabel = (children: ReactNode) =>
  Children.toArray(children).some((child) => (typeof child === 'string' ? child.trim().length > 0 : true))

const interpolateInlineLinkHrefs = (message: string, params: CustomRichParams) =>
  message.replace(INLINE_LINK_HREF_PARAM, (tag, paramName: string) => {
    const href = params[paramName]
    return typeof href === 'string' ? `<link href="${encodeURI(href)}">` : tag
  })

export const getExternalLinkTag = (href: string, Component: RichLinkComponent = 'a', className?: string) =>
  renderExternalLink.bind(null, href, Component, className)

export const parseInlineRichLinks = (
  message: string,
  Component: RichLinkComponent = 'a',
  className?: string,
  onError: (reason: string) => void = (reason) => console.error('customRich: invalid inline link', { reason }),
) => {
  const inlineLinks = [...message.matchAll(INLINE_LINK_TAG)]
  const linkCount = message.match(/<link\b/g)?.length ?? 0
  const closingLinkCount = message.match(/<\/link>/g)?.length ?? 0
  if (inlineLinks.length !== linkCount || closingLinkCount !== linkCount) {
    onError('link count does not match the message')
    return { message, tags: {}, isValid: false }
  }

  const tags: Record<string, RichTag> = {}
  let linkIndex = 0
  const formattedMessage = message.replace(INLINE_LINK_TAG, (_match, href: string, label: string) => {
    const tag = `inlineLink${linkIndex++}`
    tags[tag] = (children) => {
      if (isInternalUrl(href)) {
        return (
          <Link href={href} className={className}>
            {hasLinkLabel(children) ? children : href}
          </Link>
        )
      }
      if (isMailtoUrl(href)) {
        return (
          <a href={href} className={className}>
            {hasLinkLabel(children) ? children : href}
          </a>
        )
      }
      if (!isHttpUrl(href)) {
        onError(`invalid URL for ${tag}`)
        return hasLinkLabel(children) ? children : href
      }
      return getExternalLinkTag(href, Component, className)(hasLinkLabel(children) ? children : href)
    }
    return `<${tag}>${label}</${tag}>`
  })

  return { message: formattedMessage, tags, isValid: true }
}

export const getCustomRichTags = (
  t: Translations,
  env: Environment = Environment.BC,
  linkTranslations?: Translations,
) => {
  const support = getEnvVarClient('SUPPORT_EMAIL', env)
  const getLinkUrl = (key: 'faqUrl' | 'abcSiteUrl') => {
    const translations = linkTranslations ?? t
    const translationKey = linkTranslations?.has(key) ? key : `links.${key}`
    return (linkTranslations || hasTranslatedLinks(env)) && translations.has(translationKey)
      ? translations(translationKey)
      : ''
  }
  const getFaqUrl = () => getLinkUrl('faqUrl')
  const getAbcUrl = () => getLinkUrl('abcSiteUrl')
  const faq = (children: ReactNode) => {
    const url = getFaqUrl()
    return getExternalLinkTag(url, 'a', 'font-inherit')(hasLinkLabel(children) ? children : url)
  }
  const abc = (children: ReactNode) => {
    const url = getAbcUrl()
    return url ? (
      <Link href={url} target="_blank" rel="noreferrer noopener" className="font-inherit">
        {children}
      </Link>
    ) : (
      children
    )
  }

  const tags = {
    error: (children) => <span className="error">{children}</span>,
    b: (children) => <span className="bold">{children}</span>,
    i: (children) => <span className="italic">{children}</span>,
    br: () => <br />,
    link: faq,
    faq,
    support: (children) => (
      <Link href={`mailto:${support}`} className="font-inherit">
        {children}
      </Link>
    ),
    abc,
    abcAssociation: abc,
    underline: (children) => <span style={{ textDecoration: 'underline' }}>{children}</span>,
    green: (children) => <span className="font-inherit green-ghgp">{children}</span>,
    purple: (children) => <span className="font-inherit purple-ghgp">{children}</span>,
    white: (children) => <span style={{ color: 'white !important', fontSize: 'font-inherit' }}>{children}</span>,
    ul: (children) => <ul>{children}</ul>,
    li: (children) => <li>{children}</li>,
  } satisfies Record<string, (children: ReactNode) => ReactNode>
  return tags
}

const renderCustomRich = (
  t: Translations,
  key: string,
  params: CustomRichParams,
  env: Environment,
  locale: string | undefined,
  linkTranslations?: Translations,
) => {
  const tags = { ...getCustomRichTags(t, env, linkTranslations), ...params }
  if (!locale) {
    return t.rich(key, tags)
  }

  const rawMessage = t.raw(key)
  if (typeof rawMessage !== 'string') {
    return t.rich(key, tags)
  }

  const message = interpolateInlineLinkHrefs(rawMessage, params)
  if (!/<link\b[^>]*\bhref\s*=/.test(message)) {
    return t.rich(key, tags)
  }

  const linkClassName = typeof params.linkClassName === 'string' ? params.linkClassName : 'font-inherit'
  const parsedMessage = parseInlineRichLinks(message, 'a', linkClassName, (reason) =>
    console.error('customRich: invalid translated link', { key, reason }),
  )
  if (!parsedMessage.isValid) {
    return message
  }

  const translator = createTranslator({
    locale,
    messages: { customRichMessage: parsedMessage.message },
    onError: (error) => console.error('customRich: invalid translated rich message', { key, error }),
    getMessageFallback: () => message,
  })
  return translator.rich('customRichMessage', { ...tags, ...parsedMessage.tags })
}

type InlineLinkRichMessageProps = {
  t: Translations
  messageKey: string
  params: CustomRichParams
  env: Environment
  locale?: string
  linkTranslations?: Translations
}

const InlineLinkRichMessage = ({
  t,
  messageKey,
  params,
  env,
  locale,
  linkTranslations,
}: InlineLinkRichMessageProps) => {
  const currentLocale = useLocale()
  return <>{renderCustomRich(t, messageKey, params, env, locale ?? currentLocale, linkTranslations)}</>
}

export const customRich = (t: Translations, key: string, options: CustomRichOptions = {}) => {
  const { env = Environment.BC, locale, params = {}, linkTranslations } = options
  const rawMessage = t.raw(key)
  if (!locale && typeof rawMessage === 'string' && /<link\b[^>]*\bhref\s*=/.test(rawMessage)) {
    return (
      <InlineLinkRichMessage t={t} messageKey={key} params={params} env={env} linkTranslations={linkTranslations} />
    )
  }
  return renderCustomRich(t, key, params, env, locale, linkTranslations)
}
