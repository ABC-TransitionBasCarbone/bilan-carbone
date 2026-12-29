import Block from '@abc-transitionbascarbone/common/components/base/Block'
import { Environment } from '@abc-transitionbascarbone/common/db/enums'
import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { getEnvVarClient } from '@abc-transitionbascarbone/common/utils/environmentClient'
import { Alert } from '@mui/material'
import { getTranslations } from 'next-intl/server'

interface Props {
  environment: Environment
}

const CannotCreateStudy = async ({ environment }: Props) => {
  const t = await getTranslations('study')
  const supportEmail = getEnvVarClient('SUPPORT_EMAIL', environment)

  return (
    <Block>
      <Alert
        className="p0"
        severity="info"
        slotProps={{ message: { className: 'grow flex align-center justify-between gapped' } }}
      >
        <div>
          <p>{customRich(t, 'cannotCreateStudy', {}, environment)}</p>
          <p>
            {customRich(
              t,
              'canCreateFootPrint',
              {
                footprintsPageUrl: '/mes-empreintes',
                supportUrl: `mailto:${supportEmail}`,
              },
              undefined,
              true,
            )}
          </p>
        </div>
      </Alert>
    </Block>
  )
}

export default CannotCreateStudy
