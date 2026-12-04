import { Button } from "@bayes-platform/app-ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@bayes-platform/app-ui/components/dialog"
import type { AgentParamsDto, AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { SaveIcon } from "lucide-react"
import { useState } from "react"
import { SaveVersionForm } from "./SaveVersionForm"

export type SaveVersionButtonProps = {
  agent: AgentParamsDto
  draft: AgentVersionOutputDto
  productionRevision: number | undefined
}

/**
 * Saves the draft as a version, in a dialog that asks its name. The settings panel keeps its
 * changes in the draft; saving freezes it, and the next change starts a new draft.
 */
export function SaveVersionButton({ agent, draft, productionRevision }: SaveVersionButtonProps) {
  const [isOpen, setIsOpen] = useState(false)
  const revision = draft.revision
  return (
    <>
      <Button size="sm" onClick={() => setIsOpen(true)}>
        <SaveIcon data-icon="inline-start" aria-hidden />
        <Trans>Save version</Trans>
      </Button>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              <Trans>Save version {revision}?</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>Version {revision} is frozen. Later changes start a new draft version.</Trans>
            </DialogDescription>
          </DialogHeader>
          <SaveVersionForm
            agent={agent}
            draft={draft}
            productionRevision={productionRevision}
            onSaved={() => setIsOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
