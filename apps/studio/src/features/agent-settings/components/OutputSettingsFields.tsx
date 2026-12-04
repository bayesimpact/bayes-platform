import { Trans } from "@lingui/react/macro"
import { type UseFormReturn, useWatch } from "react-hook-form"
import type { AgentSettingsFormValues } from "../schemas"
import { OutputSchemaEditor } from "./OutputSchemaEditor"

export type OutputSettingsFieldsProps = {
  form: UseFormReturn<AgentSettingsFormValues>
  isDisabled: boolean
}

/** What an extraction agent returns for a document: the fields it must find. */
export function OutputSettingsFields({ form, isDisabled }: OutputSettingsFieldsProps) {
  const schema = useWatch({ control: form.control, name: "outputJsonSchema" })
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        <Trans>The fields the agent extracts from each document.</Trans>
      </p>
      <OutputSchemaEditor
        value={schema}
        isDisabled={isDisabled}
        hasOrdering={false}
        onChange={(next) => form.setValue("outputJsonSchema", next, { shouldValidate: true })}
      />
    </div>
  )
}
