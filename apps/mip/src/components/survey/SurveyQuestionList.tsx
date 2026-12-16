import { GroupedElement } from '@/components/survey/surveyGrouping'
import { createMipEngine } from '@/lib/publicodes/mip-engine'
import { MipRulesMeta } from '@/lib/publicodes/mip-rules'
import { InputQuestion, MosaicQuestion } from '@abc-transitionbascarbone/common/components/publicodes/form'
import { Alert, Button } from '@mui/material'
import { useTranslations } from 'next-intl'
import { Fragment } from 'react'
import styles from './Survey.module.css'

type MipEngine = ReturnType<typeof createMipEngine>

interface Props {
  groupedElements: GroupedElement[]
  notifications: MipRulesMeta['notifications']
  engine: MipEngine
  setValue: (ruleName: string, value: string | number | boolean | undefined) => void
}

const SurveyQuestionList = ({ groupedElements, notifications, engine, setValue }: Props) => {
  const t = useTranslations('survey')

  return (
    <div className="p0">
      {groupedElements.map((group) =>
        group.type === 'mosaic' ? (
          <Fragment key={group.parent}>
            {group.plancherWarning && (
              <Alert severity="warning">{t('warning.plancher', { message: group.plancherWarning })}</Alert>
            )}
            <MosaicQuestion
              parent={group.parent}
              elements={group.elements}
              engine={engine}
              containerVariant="flat"
              defaultAsPlaceholder
              onChange={(ruleName, value) => setValue(ruleName, value)}
            />
          </Fragment>
        ) : (
          <Fragment key={group.el.id}>
            {group.plancherWarning && (
              <Alert severity="warning">{t('warning.plancher', { message: group.plancherWarning })}</Alert>
            )}
            <InputQuestion
              formElement={group.el}
              engine={engine}
              containerVariant="flat"
              defaultAsPlaceholder
              onChange={(ruleName, value) => setValue(ruleName, value)}
            />
          </Fragment>
        ),
      )}
      {notifications.map(({ ruleName, description, severity }) => (
        <Alert
          key={ruleName}
          severity={severity ?? 'info'}
          action={
            <Button
              className={styles.notificationAction}
              color="inherit"
              size="small"
              onClick={() => setValue(ruleName, false)}
            >
              {t('notification.understood')}
            </Button>
          }
        >
          {description}
        </Alert>
      ))}
    </div>
  )
}

export default SurveyQuestionList
