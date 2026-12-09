import { useSidePanelOpener } from "@bayes-platform/app-ui/compositions/use-side-panel-opener"
import type { ConversationFormOutputDto } from "@bayes-platform/chat-contracts"
import { useLingui } from "@lingui/react/macro"
import { ClipboardListIcon } from "lucide-react"
import { FORMS_TAB_ID } from "./use-conversation-panel"

/**
 * Declares the conversation's forms to the side panel, which lists them behind its « + » button
 * while it shows, in place of the Forms button of the bar: with the button's icon and its text,
 * which says whether a form is still in progress. Nothing is declared while the conversation has
 * no form, as the button does not show then. Without a host, it does nothing.
 */
export function useFormsOpener(forms: ConversationFormOutputDto[], openForms: () => void) {
  const { t } = useLingui()
  const isInProgress = forms.some((form) => form.status === "in_progress")
  useSidePanelOpener(
    forms.length === 0
      ? null
      : {
          id: FORMS_TAB_ID,
          // The Forms button's own texts.
          title: isInProgress ? t`Form in progress` : t`Completed form`,
          icon: <ClipboardListIcon aria-hidden />,
          open: openForms,
        },
  )
}
