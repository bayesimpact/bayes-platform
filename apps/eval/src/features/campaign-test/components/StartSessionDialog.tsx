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
import type {
  ConversationDocumentTagFilterDto,
  StartTesterSessionInputDto,
} from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { useState } from "react"

export type StartSessionDialogProps = {
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  /** The tags the session may narrow the agent's search to. */
  documentTagFilter: ConversationDocumentTagFilterDto
  isPending: boolean
  /** Starts the session with the id of the tag picked, or none to take the agent's default. */
  onStart: (documentTagId: StartTesterSessionInputDto["documentTagId"]) => void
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
  const [pickedTagId, setPickedTagId] = useState("")
  const [hasTriedToStart, setHasTriedToStart] = useState(false)
  // The API refuses a session that picks no tag when the agent has no default.
  const isMissing = !pickedTagId && documentTagFilter.defaultTagId === null
  const handleOpenChange = (isNowOpen: boolean) => {
    // A dialog opened again starts with no pick and no error.
    if (!isNowOpen) {
      setPickedTagId("")
      setHasTriedToStart(false)
    }
    onOpenChange(isNowOpen)
  }
  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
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
          value={pickedTagId}
          defaultTagId={documentTagFilter.defaultTagId}
          isMissing={hasTriedToStart && isMissing}
          isDisabled={isPending}
          onChange={setPickedTagId}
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
              onStart(pickedTagId || undefined)
            }}
          >
            <Trans comment="Button of the dialog that starts a tester session once the knowledge base is picked">
              Start
            </Trans>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
