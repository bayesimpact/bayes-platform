import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import { DocumentTagFilterPicker } from "@bayes-platform/chat"
import type { ConversationDocumentTagFilterDto } from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { useState } from "react"

export type StartSessionDialogProps = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** The tags the session may narrow the agent's search to. */
  documentTagFilter: ConversationDocumentTagFilterDto
  isPending: boolean
  /** Starts the session with the tag picked, or none to take the agent's default. */
  onStart: (documentTagFilter: string | undefined) => void
}

/**
 * Asks which documents a new session searches, before it starts, for an agent whose settings
 * let each conversation narrow its search to one tag.
 */
export function StartSessionDialog({
  isOpen,
  onOpenChange,
  documentTagFilter,
  isPending,
  onStart,
}: StartSessionDialogProps) {
  const [scope, setScope] = useState("")
  const [hasTriedToStart, setHasTriedToStart] = useState(false)
  // The API refuses a session that picks no tag when the agent has no default.
  const isMissing = !scope && documentTagFilter.defaultValue === null
  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <Trans>Start a session</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>Pick the part of the knowledge base the agent searches in this session.</Trans>
          </DialogDescription>
        </DialogHeader>
        <DocumentTagFilterPicker
          options={documentTagFilter.options}
          value={scope}
          defaultValue={documentTagFilter.defaultValue}
          isMissing={hasTriedToStart && isMissing}
          isDisabled={isPending}
          onChange={setScope}
        />
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            <Trans>Cancel</Trans>
          </DialogClose>
          <Button
            disabled={isPending}
            onClick={() => {
              if (isMissing) {
                setHasTriedToStart(true)
                return
              }
              onStart(scope || undefined)
            }}
          >
            <Trans>Start</Trans>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
