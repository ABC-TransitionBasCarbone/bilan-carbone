import PublicClicksonPage from '@/components/pages/PublicClickson'
import DynamicTheme from '@/environments/core/providers/DynamicTheme'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { ReactNode } from 'react'

interface Props {
  children: ReactNode
}

export const metadata: Metadata = {
  title: 'Bienvenue sur Clickson PEBC',
  description: 'Mesurons les émissions de gaz à effet de serre de votre établissement!',
}

const PublicLayout = async ({ children }: Props) => {
  const t = await getTranslations('login')
  const tLinks = await getTranslations('links')
  const question = customRich(t, 'question', { env: Environment.CLICKSON, linkTranslations: tLinks })
  return (
    <DynamicTheme environment={Environment.CLICKSON}>
      <main className="h100">
        <PublicClicksonPage question={question}>{children}</PublicClicksonPage>
      </main>
    </DynamicTheme>
  )
}

export default PublicLayout
