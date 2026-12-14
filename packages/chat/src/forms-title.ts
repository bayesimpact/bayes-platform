import type { ConversationFormOutputDto } from "@bayes-platform/chat-contracts"
import type { MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"

/**
 * The name of the forms' panel, its tab's and its line's in the side panel's menus: whether a
 * form is still in progress, or every one is complete.
 */
export function formsTitleOf(forms: ConversationFormOutputDto[]): MessageDescriptor {
  return forms.some((form) => form.status === "in_progress")
    ? msg({
        message: "Form in progress",
        comment: "The panel of the forms an agent fills in, while one of them is still open",
      })
    : msg({
        message: "Completed form",
        comment: "The panel of the forms an agent fills in, once every one of them is complete",
      })
}
