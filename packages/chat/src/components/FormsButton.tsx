import { Button } from "@bayes-platform/app-ui/components/button"
import { useIsSidePanelHostOpen } from "@bayes-platform/app-ui/compositions/use-side-panel-host-open"
import type { ConversationFormOutputDto } from "@bayes-platform/chat-contracts"
import { Trans } from "@lingui/react/macro"
import { ClipboardListIcon } from "lucide-react"

export type FormsButtonProps = {
  forms: ConversationFormOutputDto[]
  isOpen: boolean
  onToggle: () => void
}

/**
 * The button that opens the forms the agents fill in, saying whether one is still in progress.
 * Hidden while the side panel shows: its « + » menu opens the forms then (`useFormsOpener`).
 */
export function FormsButton({ forms, isOpen, onToggle }: FormsButtonProps) {
  const isSidePanelOpen = useIsSidePanelHostOpen()
  const isInProgress = forms.some((form) => form.status === "in_progress")
  if (isSidePanelOpen) return null
  return (
    <Button
      variant={isOpen ? "secondary" : "outline"}
      size="sm"
      aria-pressed={isOpen}
      onClick={onToggle}
    >
      <ClipboardListIcon data-icon="inline-start" aria-hidden />
      {isInProgress ? <Trans>Form in progress</Trans> : <Trans>Completed form</Trans>}
    </Button>
  )
}
