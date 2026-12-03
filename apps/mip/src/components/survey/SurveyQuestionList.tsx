import { GroupedElement } from '@/components/survey/surveyGrouping'
import { createMipEngine } from '@/lib/publicodes/mip-engine'
import { getFamilyLodgingNotification } from '@/lib/publicodes/mip-rules'
import { InputQuestion, MosaicQuestion } from '@abc-transitionbascarbone/common/components/publicodes/form'
import { Alert } from '@mui/material'
import { useTranslations } from 'next-intl'
import { Fragment } from 'react'

type MipEngine = ReturnType<typeof createMipEngine>

interface Props {
  groupedElements: GroupedElement[]
  currentQuestion: string | null
  engine: MipEngine
  setValue: (ruleName: string, value: string | number | boolean | undefined) => void
}

const SurveyQuestionList = ({ groupedElements, currentQuestion, engine, setValue }: Props) => {
  const t = useTranslations('survey')
  const notification = getFamilyLodgingNotification(engine, currentQuestion)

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
      {notification ? <Alert severity="info">{notification}</Alert> : null}
    </div>
  )
}

export default SurveyQuestionList
