import { Checkbox } from "@bayes-platform/app-ui/components/checkbox"
import { Field, FieldDescription, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { Trans } from "@lingui/react/macro"
import { useId } from "react"
import { type UseFormReturn, useWatch } from "react-hook-form"
import { EMPTY_OUTPUT_SCHEMA } from "../output-schema"
import type { AgentSettingsFormValues } from "../schemas"
import { OutputSchemaEditor } from "./OutputSchemaEditor"

export type FillFormFieldsProps = {
  form: UseFormReturn<AgentSettingsFormValues>
  isDisabled: boolean
}

/**
 * The fillForm tool of a conversation agent: whether the agent fills a form during the
 * conversation, and the form it fills. Turned on with no form yet, it starts from an empty one.
 */
export function FillFormFields({ form, isDisabled }: FillFormFieldsProps) {
  const id = useId()
  const isEnabled = useWatch({ control: form.control, name: "fillFormEnabled" })
  const schema = useWatch({ control: form.control, name: "outputJsonSchema" })
  const setSchema = (next: Record<string, unknown>) =>
    form.setValue("outputJsonSchema", next, { shouldValidate: true })
  return (
    <div className="flex flex-col gap-4">
      <Field orientation="horizontal">
        <Checkbox
          id={id}
          checked={isEnabled}
          disabled={isDisabled}
          onCheckedChange={(isChecked) => {
            if (isChecked === true && schema === undefined) setSchema(EMPTY_OUTPUT_SCHEMA)
            form.setValue("fillFormEnabled", isChecked === true, { shouldValidate: true })
          }}
        />
        <div className="flex flex-col gap-1">
          <FieldLabel htmlFor={id} className="font-normal">
            <Trans>Form filling</Trans>
          </FieldLabel>
          <FieldDescription>
            <Trans>
              Let the agent fill a structured form from the user's answers during the conversation.
            </Trans>
          </FieldDescription>
        </div>
      </Field>
      {isEnabled ? (
        <OutputSchemaEditor
          value={schema}
          isDisabled={isDisabled}
          hasOrdering
          onChange={setSchema}
        />
      ) : null}
    </div>
  )
}
