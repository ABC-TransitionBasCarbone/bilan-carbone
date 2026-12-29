import { Translations } from '@abc-transitionbascarbone/common'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { getEnvVarClient, hasTranslatedLinks } from '@abc-transitionbascarbone/common/utils/environmentClient'
import { marked } from 'marked'
import { createTranslator, useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { Children, type ElementType, type ReactNode } from 'react'

type CustomRichParams = {
  [key: string]: ((children: ReactNode) => ReactNode) | ReactNode | string | number | undefined
}

type RichTag = (children: ReactNode) => ReactNode

type RichLinkComponent = ElementType<{
  href: string
  target: string
  rel: string
  className?: string
  children?: ReactNode
}>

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

const hasInlineMarkdownLinks = (message: string) =>
  message.includes('](') && marked.Lexer.lexInline(message, { gfm: false }).some((token) => token.type === 'link')

const needsLinkResolution = (message: string, resolveLinks: boolean) =>
  /\]\(<\{(?:faqUrl|abcSiteUrl)\}>\)/.test(message) ||
  (resolveLinks && /<(?:link|faq|abc|abcAssociation)>/.test(message))

export const getExternalLinkTag =
  (href: string, Component: RichLinkComponent = 'a', className?: string) =>
  (children: ReactNode) =>
    href ? (
      <Component href={href} target="_blank" rel="noreferrer noopener" className={className}>
        {children}
      </Component>
    ) : (
      children
    )

export const parseMarkdownLinks = (
  message: string,
  Component: RichLinkComponent = 'a',
  className?: string,
  onError: (reason: string) => void = (reason) => console.error('customRich: invalid Markdown link', { reason }),
  params: CustomRichParams = {},
) => {
  const tags: Record<string, RichTag> = {}
  let linkIndex = 0
  const formattedMessage = marked.Lexer.lexInline(message, { gfm: false })
    .map((token) => {
      if (token.type !== 'link') {
        return token.raw
      }

      const parameter = /^\{([^{}]+)\}$/.exec(token.href)?.[1]
      const value = parameter ? params[parameter] : undefined
      const href = typeof value === 'string' ? encodeURI(value) : token.href
      const tag = `inlineLink${linkIndex++}`
      tags[tag] = (children) => {
        const linkLabel = hasLinkLabel(children) ? children : href
        const target = params.linkTarget === '_blank' ? '_blank' : undefined
        const rel = target ? 'noreferrer noopener' : undefined
        if (isInternalUrl(href)) {
          return (
            <Link href={href} className={className} target={target} rel={rel}>
              {linkLabel}
            </Link>
          )
        }
        if (isMailtoUrl(href)) {
          return (
            <a href={href} className={className} target={target} rel={rel}>
              {linkLabel}
            </a>
          )
        }
        if (!isHttpUrl(href)) {
          onError(`invalid URL for ${tag}`)
          return linkLabel
        }
        return getExternalLinkTag(href, Component, className)(linkLabel)
      }
      return `<${tag}>${token.text}</${tag}>`
    })
    .join('')

  return { message: formattedMessage, tags }
}

const getCustomRichLinkTags = (getLinkUrl: (key: 'faqUrl' | 'abcSiteUrl') => string) => {
  const faq = (children: ReactNode) => {
    const url = getLinkUrl('faqUrl')
    return getExternalLinkTag(url, 'a', 'font-inherit')(hasLinkLabel(children) ? children : url)
  }
  const abc = (children: ReactNode) => {
    const url = getLinkUrl('abcSiteUrl')
    return url ? (
      <Link href={url} target="_blank" rel="noreferrer noopener" className="font-inherit">
        {children}
      </Link>
    ) : (
      children
    )
  }

  return { link: faq, faq, abc, abcAssociation: abc }
}

export const getCustomRichTags = (t: Translations, env: Environment = Environment.BC) => {
  const support = getEnvVarClient('SUPPORT_EMAIL', env)
  const linkTags = getCustomRichLinkTags((key) => {
    const translationKey = `links.${key}`
    return hasTranslatedLinks(env) && t.has(translationKey) ? t(translationKey) : ''
  })

  const tags = {
    ...linkTags,
    error: (children) => <span className="error">{children}</span>,
    b: (children) => <span className="bold">{children}</span>,
    i: (children) => <span className="italic">{children}</span>,
    br: () => <br />,
    support: (children) => (
      <Link href={`mailto:${support}`} className="font-inherit">
        {children}
      </Link>
    ),
    underline: (children) => <span style={{ textDecoration: 'underline' }}>{children}</span>,
    green: (children) => <span className="font-inherit green-ghgp">{children}</span>,
    purple: (children) => <span className="font-inherit purple-ghgp">{children}</span>,
    white: (children) => <span style={{ color: 'white !important', fontSize: 'font-inherit' }}>{children}</span>,
    ul: (children) => <ul>{children}</ul>,
    li: (children) => <li>{children}</li>,
  } satisfies Record<string, (children: ReactNode) => ReactNode>
  return tags
}

type CustomRichTags = ReturnType<typeof getCustomRichTags>

type RichMessageContent = {
  t: Translations
  messageKey: string
  rawMessage: string
  params: CustomRichParams
}

type InlineRichMessageProps = RichMessageContent & {
  locale: string
  customTags: CustomRichTags
}

type RichMessageProps = RichMessageContent & {
  env: Environment
  resolveLinks: boolean
  hasMarkdownLinks: boolean
}

const renderInlineRichMessage = ({ t, messageKey, rawMessage, params, locale, customTags }: InlineRichMessageProps) => {
  const tags = { ...customTags, ...params }
  const linkClassName = typeof params.linkClassName === 'string' ? params.linkClassName : 'font-inherit'
  const parsedMessage = parseMarkdownLinks(
    rawMessage,
    'a',
    linkClassName,
    (reason) => console.error('customRich: invalid translated link', { key: messageKey, reason }),
    params,
  )

  const translator = createTranslator({
    locale,
    messages: { customRichMessage: parsedMessage.message },
    onError: (error) => console.error('customRich: invalid translated rich message', { key: messageKey, error }),
    getMessageFallback: () => rawMessage,
  })
  return translator.rich('customRichMessage', { ...tags, ...parsedMessage.tags })
}

const RichMessage = ({ t, messageKey, rawMessage, params, env, resolveLinks, hasMarkdownLinks }: RichMessageProps) => {
  const locale = useLocale()
  const tLinks = useTranslations('links')
  const customTags = getCustomRichTags(t, env)
  const tags = resolveLinks
    ? {
        ...customTags,
        ...getCustomRichLinkTags((key) => (tLinks.has(key) ? tLinks(key) : '')),
      }
    : customTags

  if (hasMarkdownLinks) {
    const linkParams = resolveLinks
      ? {
          faqUrl: tLinks.has('faqUrl') ? tLinks('faqUrl') : '',
          abcSiteUrl: tLinks.has('abcSiteUrl') ? tLinks('abcSiteUrl') : '',
        }
      : {}
    return renderInlineRichMessage({
      t,
      messageKey,
      rawMessage,
      params: {
        ...linkParams,
        supportUrl: `mailto:${getEnvVarClient('SUPPORT_EMAIL', env)}`,
        ...params,
      },
      locale,
      customTags: tags,
    })
  }

  return t.rich(messageKey, { ...tags, ...params })
}

export const customRich = (
  t: Translations,
  key: string,
  params: CustomRichParams = {},
  env: Environment = Environment.BC,
  resolveLinks = false,
) => {
  const rawMessage = t.raw(key)
  if (typeof rawMessage !== 'string') {
    return t.rich(key, { ...getCustomRichTags(t, env), ...params })
  }

  const shouldResolveLinks = needsLinkResolution(rawMessage, resolveLinks)
  const hasMarkdownLinks = hasInlineMarkdownLinks(rawMessage)
  if (!shouldResolveLinks && !hasMarkdownLinks) {
    return t.rich(key, { ...getCustomRichTags(t, env), ...params })
  }

  return (
    <RichMessage
      t={t}
      messageKey={key}
      rawMessage={rawMessage}
      params={params}
      env={env}
      resolveLinks={shouldResolveLinks}
      hasMarkdownLinks={hasMarkdownLinks}
    />
  )
}
