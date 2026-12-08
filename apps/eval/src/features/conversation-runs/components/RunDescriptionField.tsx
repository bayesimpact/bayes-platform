import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH } from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"

export type RunDescriptionFieldProps = {
  value: string
  onChange: (value: string) => void
  onBlur: () => void
  isInvalid: boolean
  /** Whether the field takes the focus when it shows: it does once a person asks to edit. */
  takesFocus?: boolean
}

/** The description of a run: why it was made, what it showed. */
export function RunDescriptionField({
  value,
  onChange,
  onBlur,
  isInvalid,
  takesFocus = false,
}: RunDescriptionFieldProps) {
  const { t, i18n } = useLingui()
  const textId = useId()
  const maxLength = i18n.number(CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH)
  return (
    <Field data-invalid={isInvalid}>
      <FieldLabel htmlFor={textId}>
        <Trans comment="What a person writes about a run of an evaluation">
          Description (optional)
        </Trans>
      </FieldLabel>
      <Textarea
        id={textId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        maxLength={CONVERSATION_RUN_DESCRIPTION_MAX_LENGTH}
        placeholder={t`e.g. Checks the answers after the new pricing page`}
        aria-invalid={isInvalid}
        autoFocus={takesFocus}
      />
      {isInvalid ? (
        <FieldError>
          <Trans>The description holds {maxLength} characters at most.</Trans>
        </FieldError>
      ) : (
        <FieldDescription>
          <Trans>Why the run was made, or what it showed.</Trans>
        </FieldDescription>
      )}
    </Field>
  )
}
