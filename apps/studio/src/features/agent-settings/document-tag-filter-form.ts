import type { UseFormReturn } from "react-hook-form"
import type { AgentSettingsFormValues } from "./schemas"

/**
 * Takes a tag out of the document tag filter the form holds, and out of its default when it is
 * that tag: the filter picks among the agent's tags, so a tag the person removes from the agent or
 * from the filter goes with its default, which the API would refuse.
 */
export function leaveDocumentTagFilter(
  form: UseFormReturn<AgentSettingsFormValues>,
  tagId: string,
): void {
  const options = { shouldDirty: true }
  const scopeTagIds = form.getValues("documentTagFilterTagIds")
  if (scopeTagIds.includes(tagId)) {
    form.setValue(
      "documentTagFilterTagIds",
      scopeTagIds.filter((scopeTagId) => scopeTagId !== tagId),
      options,
    )
  }
  if (form.getValues("documentTagFilterDefault") === tagId) {
    form.setValue("documentTagFilterDefault", "", options)
  }
}
