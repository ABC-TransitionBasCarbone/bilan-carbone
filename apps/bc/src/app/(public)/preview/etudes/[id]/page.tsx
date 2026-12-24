import withPdfAuth, { PdfAuthProps } from '@/components/hoc/withPdfAuth'
import DynamicTheme from '@/environments/core/providers/DynamicTheme'
import PDFSummaryContainer from './PDFSummaryContainer'

const PDFPreviewPage = async ({ study, environment, locale, situations }: PdfAuthProps) => {
  return (
    <DynamicTheme environment={environment}>
      <PDFSummaryContainer study={study} environment={environment} locale={locale} situations={situations} />
    </DynamicTheme>
  )
}

export default withPdfAuth(PDFPreviewPage)
