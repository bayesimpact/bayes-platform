import type { UseFormReturn } from "react-hook-form"
import type { AgentSettingsFormValues } from "./schemas"

/**
 * Takes a tag out of the document tag filter the form holds, with the default that names it: the
 * scope picks among the agent's tags, so a tag the person removes from the agent or from the
 * scope goes with its default, which the API would refuse.
 */
export function leaveDocumentTagFilter(
  form: UseFormReturn<AgentSettingsFormValues>,
  tagId: string,
  tagName: string | undefined,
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
  if (tagName && form.getValues("documentTagFilterDefault").trim() === tagName) {
    form.setValue("documentTagFilterDefault", "", options)
  }
}
