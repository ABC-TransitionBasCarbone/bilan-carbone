'use client'

import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { useLocale, useTranslations } from 'next-intl'
import GlossaryIconModal from '../modals/GlossaryIconModal'

const WasteEmissionFactorModal = () => {
  const t = useTranslations('emissionFactors.table')
  const locale = useLocale()
  const modalContent = customRich(t, 'wasteModalContent', {}, Environment.BC, undefined, locale)

  return (
    <GlossaryIconModal title="wasteModalTitle" label="waste-emission-factor-modal" tModal="emissionFactors.table">
      <p>{modalContent}</p>
    </GlossaryIconModal>
  )
}

export default WasteEmissionFactorModal
