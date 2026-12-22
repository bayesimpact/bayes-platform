import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { NativeSelect, NativeSelectOption } from "@bayes-platform/app-ui/components/native-select"
import { Trans, useLingui } from "@lingui/react/macro"
import { useId } from "react"

export type DocumentTagFilterPickerProps = {
  /** The tags the conversation may pick. Two may share a name: the id tells them apart. */
  options: { id: string; name: string }[]
  /** The id of the tag the person picked: "" for nothing yet. */
  value: string
  /** The id of the tag a conversation that picks none takes, or `null` when the agent has none. */
  defaultTagId: string | null
  /** Whether to say that a pick is needed: the agent has no default and the person tried to send. */
  isMissing: boolean
  isDisabled?: boolean
  onChange: (value: string) => void
}

/**
 * The part of the knowledge base a new conversation searches, for an agent whose settings let each conversation
 * narrow its search to one tag: the tags it may pick, its default first when it has one.
 */
export function DocumentTagFilterPicker({
  options,
  value,
  defaultTagId,
  isMissing,
  isDisabled = false,
  onChange,
}: DocumentTagFilterPickerProps) {
  const { t } = useLingui()
  const id = useId()
  const label = t({
    message: "Knowledge base",
    comment: "The part of the agent's knowledge base, by tag, that a new conversation searches",
  })
  const defaultValue = options.find((option) => option.id === defaultTagId)?.name
  return (
    <Field data-invalid={isMissing}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect
        id={id}
        value={value}
        disabled={isDisabled}
        aria-invalid={isMissing}
        onChange={(event) => onChange(event.target.value)}
      >
        <NativeSelectOption value="">
          {defaultValue
            ? t`Default: ${defaultValue}`
            : t({
                message: "Pick a tag",
                comment:
                  "Empty choice of the select of the document tags a new conversation searches",
              })}
        </NativeSelectOption>
        {options.map((option) => (
          <NativeSelectOption key={option.id} value={option.id}>
            {option.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {isMissing ? (
        <FieldError>
          <Trans>Pick the part of the knowledge base to search: this agent has no default.</Trans>
        </FieldError>
      ) : (
        <FieldDescription>
          <Trans>The agent searches only the part of the knowledge base with this tag.</Trans>
        </FieldDescription>
      )}
    </Field>
  )
}
