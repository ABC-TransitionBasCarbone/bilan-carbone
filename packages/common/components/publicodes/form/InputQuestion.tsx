import { FILTER_RULE_KEY, OnFieldChange } from '@abc-transitionbascarbone/common/publicodes/form/utils'
import { usePublicodesRuleTranslation } from '@abc-transitionbascarbone/common/publicodes/hooks'
import Box from '@mui/material/Box'
import { EvaluatedFormElement } from '@publicodes/forms'
import Engine, { type Rule } from 'publicodes'
import type { ReactNode } from 'react'
import { InputField as PublicodesInputField } from './InputField'
import { QuestionContainer } from './QuestionContainer'

interface InputQuestionProps<RuleName extends string> {
  formElement: EvaluatedFormElement<RuleName>
  onChange: OnFieldChange<RuleName>
  engine?: Engine<RuleName>
  containerVariant?: 'default' | 'flat'
  defaultAsPlaceholder?: boolean
  description?: ReactNode
}

export const InputQuestion = <RuleName extends string>({
  formElement,
  onChange,
  engine,
  containerVariant = 'default',
  defaultAsPlaceholder = false,
  description: descriptionOverride,
}: InputQuestionProps<RuleName>) => {
  const translation = usePublicodesRuleTranslation(formElement.id)
  const rawRule: Rule | undefined = engine?.getParsedRules()[formElement.id]?.rawNode
  const question = translation?.question
  const description = descriptionOverride ?? translation?.description ?? rawRule?.description

  const suggestions = rawRule?.suggestions
  const isFilteringQuestion = formElement.id === FILTER_RULE_KEY

  return (
    <Box key={formElement.id} className="mb2">
      <QuestionContainer
        label={question ?? formElement.label ?? formElement.id}
        description={description}
        variant={containerVariant}
      >
        <PublicodesInputField
          formElement={formElement}
          onChange={onChange}
          suggestions={suggestions}
          isFilteringQuestion={isFilteringQuestion}
          defaultAsPlaceholder={defaultAsPlaceholder}
        />
      </QuestionContainer>
    </Box>
  )
}
