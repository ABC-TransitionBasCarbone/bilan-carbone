import { customRich, parseInlineRichLinks } from '@abc-transitionbascarbone/common/utils/customRich'
import { Link, Typography } from '@mui/material'
import { createTranslator, useLocale } from 'next-intl'
import { ReactNode } from 'react'
import styles from '../SurveyCompletion.module.css'

const reportError = (ruleKey: string, reason: string) =>
  console.error('InformationDescription: invalid model content', { ruleKey, reason })

export const formatInformationDescription = (
  description: string,
  ruleKey: string,
  locale: string,
  onSkip?: () => void,
) => {
  const richDescription = description.replace(/<br\s*\/>|<br\s*>(?!<\/br>)|\r?\n/gi, '<br></br>')
  const parsedLinks = parseInlineRichLinks(richDescription, Link, undefined, (reason) => reportError(ruleKey, reason))
  if (!parsedLinks.isValid) {
    return description
  }

  const message = parsedLinks.message.replace(/['{}]/g, (character) =>
    character === "'" ? "''" : character === '{' ? '{mipOpenBrace}' : '{mipCloseBrace}',
  )

  const t = createTranslator({
    locale,
    messages: { description: message },
    onError: (error) => reportError(ruleKey, error.message),
    getMessageFallback: () => description,
  })
  return customRich(t, 'description', {
    params: {
      ...parsedLinks.tags,
      mipOpenBrace: '{',
      mipCloseBrace: '}',
      skip: (children: ReactNode) =>
        onSkip ? (
          <button type="button" className={styles.skipQuestion} onClick={onSkip} data-testid="survey-skip-question">
            {children}
          </button>
        ) : (
          <span className="italic">{children}</span>
        ),
    },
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
