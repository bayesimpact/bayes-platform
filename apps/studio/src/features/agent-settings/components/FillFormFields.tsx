import { FieldDescription, FieldError } from "@bayes-platform/app-ui/components/field"
import { Trans } from "@lingui/react/macro"
import { type UseFormReturn, useWatch } from "react-hook-form"
import { EMPTY_OUTPUT_SCHEMA } from "../output-schema"
import type { AgentSettingsFormValues } from "../schemas"
import { OutputSchemaEditor } from "./OutputSchemaEditor"
import { SwitchSetting } from "./SwitchSetting"

export type FillFormFieldsProps = {
  form: UseFormReturn<AgentSettingsFormValues>
  isDisabled: boolean
}

/**
 * The fillForm tool of a conversation agent: whether the agent fills a form during the
 * conversation, and the form it fills. Turned on with no form yet, it starts from an empty one.
 */
export function FillFormFields({ form, isDisabled }: FillFormFieldsProps) {
  const isEnabled = useWatch({ control: form.control, name: "fillFormEnabled" })
  const schema = useWatch({ control: form.control, name: "outputJsonSchema" })
  const isSchemaInvalid = form.getFieldState("outputJsonSchema", form.formState).invalid
  const setSchema = (next: Record<string, unknown> | string) =>
    form.setValue("outputJsonSchema", next, { shouldValidate: true })
  return (
    <div className="flex flex-col gap-4 rounded-lg border p-4">
      <SwitchSetting
        title={<Trans>Form filling</Trans>}
        description={
          <Trans>
            Let the agent fill a structured form from the user's answers during the conversation.
          </Trans>
        }
        isChecked={isEnabled}
        isDisabled={isDisabled || typeof schema === "string"}
        onChange={(isChecked) => {
          if (isChecked && schema === undefined) setSchema(EMPTY_OUTPUT_SCHEMA)
          form.setValue("fillFormEnabled", isChecked, { shouldValidate: true })
        }}
      />
      {isEnabled ? (
        <div className="flex flex-col gap-3">
          <FieldDescription>
            <Trans>
              Define the form fields the agent should fill. The field order is the order in which
              the agent asks its questions.
            </Trans>
          </FieldDescription>
          <OutputSchemaEditor
            value={schema}
            isDisabled={isDisabled}
            hasOrdering
            onChange={setSchema}
          />
          {isSchemaInvalid && typeof schema !== "string" ? (
            <FieldError>
              <Trans>Output JSON schema must be a valid JSON object</Trans>
            </FieldError>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
