import { SidePanelHostContext } from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useShowSidePanelTab } from "@bayes-platform/app-ui/compositions/use-show-side-panel-tab"
import { useContext, useState } from "react"
import type { RatedFeedbackDraft, RatedFeedbackValues } from "@/lib/rated-feedback"

/** The tab of the feedback in the side panel. */
const SESSION_FEEDBACK_TAB_ID = "session-feedback"

/**
 * The tester's feedback on a session, a tab of the side panel beside the chat's own (the forms,
 * the resources). The session's button opens it, brings it in front with the focus when another
 * tab hides it, and closes it only from the front. What the tester wrote lives here, above the
 * tab: closing it, from its button, its tab or the panel, only hides it, and it opens again as
 * they left it, until the session changes, which mounts the page afresh.
 */
export function useFeedbackTab() {
  const host = useContext(SidePanelHostContext)
  const showTab = useShowSidePanelTab()
  const [isOpen, setIsOpen] = useState(false)
  const [values, setValues] = useState<RatedFeedbackValues | null>(null)
  // The page renders under the host of `_authenticated.tsx`, which says which tab is in front.
  const isInFront = isOpen && host?.activeTabId === SESSION_FEEDBACK_TAB_ID
  const draft: RatedFeedbackDraft = { values, save: setValues }
  return {
    id: SESSION_FEEDBACK_TAB_ID,
    isOpen,
    /** Whether the feedback is the tab in front, which the session's button shows pressed. */
    isInFront,
    /** What the session's button does: opens, brings in front, or closes from the front. */
    press: () => {
      if (!isOpen) setIsOpen(true)
      else if (isInFront) setIsOpen(false)
      else showTab(SESSION_FEEDBACK_TAB_ID)
    },
    close: () => setIsOpen(false),
    draft,
  }
}
