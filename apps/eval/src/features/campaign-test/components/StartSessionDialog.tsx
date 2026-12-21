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
  /** Starts the session with the tag picked, or none to take the agent's default. */
  onStart: (documentTagFilter: StartTesterSessionInputDto["documentTagFilter"]) => void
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
  const [pickedTag, setPickedTag] = useState("")
  const [hasTriedToStart, setHasTriedToStart] = useState(false)
  // The API refuses a session that picks no tag when the agent has no default.
  const isMissing = !pickedTag && documentTagFilter.defaultValue === null
  const handleOpenChange = (isNowOpen: boolean) => {
    // A dialog opened again starts with no pick and no error.
    if (!isNowOpen) {
      setPickedTag("")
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
          value={pickedTag}
          defaultValue={documentTagFilter.defaultValue}
          isMissing={hasTriedToStart && isMissing}
          isDisabled={isPending}
          onChange={setPickedTag}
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
              onStart(pickedTag || undefined)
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
