import PublicTiltPage from '@/components/pages/PublicTilt'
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
  title: 'Bilan Carbone + pour les associations',
  description: 'Découvrez le logiciel Bilan Carbone + pour les associations',
}

const PublicLayout = async ({ children }: Props) => {
  const t = await getTranslations()
  const question = customRich(t, 'login.question', { env: Environment.TILT })
  return (
    <DynamicTheme environment={Environment.TILT}>
      <main className="h100">
        <PublicTiltPage question={question}>{children}</PublicTiltPage>
      </main>
    </DynamicTheme>
  )
}

export default PublicLayout
