import { customRich } from '@abc-transitionbascarbone/common/utils/customRich'
import { Alert } from '@mui/material'
import { useTranslations } from 'next-intl'

const UserToValidate = () => {
  const t = useTranslations('home')
  return (
    <Alert severity="info">
      {customRich(t, 'userToValidate', {
        params: {
          teamPageUrl: '/equipe',
        },
      })}
    </Alert>
  )
}

export default UserToValidate
