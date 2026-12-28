'use client'
import type { FullStudy } from '@/db/study'
import DynamicComponent from '@/environments/core/utils/DynamicComponent'
import { getMessages } from '@/i18n/utils'
import type { Situation } from '@abc-transitionbascarbone/common/db'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { LocaleType } from '@abc-transitionbascarbone/common/i18n/config'
import { NextIntlClientProvider } from 'next-intl'
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'

const PDFSummaryClickson = dynamic(() => import('@/environments/clickson/study/PDF/PDFSummary'))
const PDFSummaryCut = dynamic(() => import('@/environments/cut/study/PDF/PDFSummary'))

interface Props {
  study: FullStudy
  environment: Environment
  locale: LocaleType
  situations: Pick<Situation, 'studySiteId' | 'situation'>[]
}

const PDFSummaryContainer = ({ study, environment, locale, situations }: Props) => {
  const [messages, setMessages] = useState<{ locale: LocaleType; messages: object } | null>(null)

  useEffect(() => {
    const setMessagesLocaleEnvironment = async () => {
      const messages = await getMessages(locale, environment)
      setMessages(messages)
    }
    setMessagesLocaleEnvironment()
  }, [environment, locale])

  if (!messages) {
    return null
  }

  return (
    <NextIntlClientProvider locale={messages.locale} messages={messages.messages}>
      <DynamicComponent
        forceEnvironment={environment}
        environmentComponents={{ [Environment.CLICKSON]: <PDFSummaryClickson study={study} situations={situations} /> }}
        defaultComponent={<PDFSummaryCut study={study} situations={situations} />}
      />
    </NextIntlClientProvider>
  )
}

export default PDFSummaryContainer
