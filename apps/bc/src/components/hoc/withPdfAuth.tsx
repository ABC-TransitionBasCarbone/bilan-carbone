import { FullStudy } from '@/db/study'
import { getPdfPreviewData } from '@/services/pdfPreview'
import { NOT_FOUND } from '@/services/permissions/check'
import NotFound from '@abc-transitionbascarbone/common/components/pages/NotFound'
import type { Situation } from '@abc-transitionbascarbone/common/db'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { LocaleType } from '@abc-transitionbascarbone/common/i18n/config'
import { NOT_AUTHORIZED } from '@abc-transitionbascarbone/common/services/permissions/check'
import { headers } from 'next/headers'
import React from 'react'

export type PdfAuthProps = {
  study: FullStudy
  environment: Environment
  locale: LocaleType
  situations: Pick<Situation, 'studySiteId' | 'situation'>[]
}

interface Props {
  params: Promise<{
    id: string
  }>
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const withPdfAuth = (WrappedComponent: React.ComponentType<any & PdfAuthProps>) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const Component = async (props: any & Props) => {
    const params = await props.params
    const studyId = params.id

    if (!studyId) {
      console.error('studyId not found')
      return <NotFound />
    }

    // Only use PDF JWT authentication
    const headersList = await headers()
    const url = headersList.get('x-url')

    let pdfToken: string | null = null
    if (url) {
      try {
        const urlObj = new URL(url)
        pdfToken = urlObj.searchParams.get('t')
      } catch (error) {
        console.error('Invalid URL in x-url header:', error)
      }
    }

    if (!pdfToken) {
      return <NotFound />
    }

    const result = await getPdfPreviewData(pdfToken, studyId)
    if (!result.success) {
      if (result.errorMessage === NOT_AUTHORIZED || result.errorMessage === NOT_FOUND) {
        return <NotFound />
      }
      throw new Error(result.errorMessage)
    }

    return <WrappedComponent {...props} {...result.data} />
  }

  Component.displayName = 'WithPdfAuth'
  return Component
}

export default withPdfAuth
