import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import type { ConversationFormOutputDto } from "@bayes-platform/chat-contracts"
import { useLingui } from "@lingui/react/macro"
import { ClipboardListIcon } from "lucide-react"
import { formsTitleOf } from "../forms-title"
import { FORMS_TAB_ID } from "./use-conversation-panel"

/**
 * Declares the conversation's forms to the side panel, whose menus list them, with their panel's
 * name, which says whether a form is still in progress. Nothing is declared while the
 * conversation has no form.
 */
export function useFormsOpener(forms: ConversationFormOutputDto[], openForms: () => void) {
  const { t } = useLingui()
  useSidePanelOpener(
    forms.length === 0
      ? null
      : {
          id: FORMS_TAB_ID,
          title: t(formsTitleOf(forms)),
          icon: <ClipboardListIcon aria-hidden />,
          open: openForms,
        },
  )
}
