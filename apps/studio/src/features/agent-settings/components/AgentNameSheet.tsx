import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@bayes-platform/app-ui/components/sheet"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useBlocker, useNavigate, useSearch } from "@tanstack/react-router"
import { useState } from "react"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import { AgentNameForm } from "./AgentNameForm"

export type AgentNameSheetProps = {
  agent: AgentParamsDto
  agentName: string
}

/**
 * The agent's name, in a sheet over the page, which the sidebar opens (`rename` in the URL) for
 * a person who may change the agent. A new name applies at once, in production too, so nothing
 * saves by itself: the sheet keeps the name the person typed and did not save, and asks before
 * it closes with it, as the browser does before a reload.
 */
export function AgentNameSheet({ agent, agentName }: AgentNameSheetProps) {
  const navigate = useNavigate()
  const isOpen = useSearch({ strict: false, select: (search) => search.rename === true })
  const [draft, setDraft] = useState<string | undefined>(undefined)
  const [isAskingToClose, setIsAskingToClose] = useState(false)
  const closeNow = () => {
    setDraft(undefined)
    setIsAskingToClose(false)
    void navigate({ to: ".", search: (previous) => ({ ...previous, rename: undefined }) })
  }
  const close = () => (draft === undefined ? closeNow() : setIsAskingToClose(true))
  // The sheet stands over the page, which the person leaves only by closing it: the browser
  // alone may still drop the name typed, on a reload.
  useBlocker({
    shouldBlockFn: () => false,
    enableBeforeUnload: () => draft !== undefined,
    disabled: !isOpen,
  })
  return (
    <>
      <Sheet
        open={isOpen}
        onOpenChange={(isNowOpen) => {
          if (!isNowOpen) close()
        }}
      >
        <SheetContent side="right" className="gap-0 data-[side=right]:w-full">
          <SheetHeader className="border-b pr-12">
            <SheetTitle>
              <Trans comment="The title of the sheet that renames an agent">
                Rename {agentName}
              </Trans>
            </SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {isOpen ? (
              <AgentNameForm
                agent={agent}
                agentName={agentName}
                draft={draft}
                onDraftChange={setDraft}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        isOpen={isAskingToClose}
        onOpenChange={(isNowOpen) => {
          if (!isNowOpen) setIsAskingToClose(false)
        }}
        title={<Trans>Unsaved changes</Trans>}
        description={
          <Trans>You have unsaved changes that will be lost. Do you want to discard them?</Trans>
        }
        confirmLabel={
          <Trans comment="Drops the changes of a form that are not saved">Discard</Trans>
        }
        isDestructive
        isPending={false}
        onConfirm={closeNow}
      />
    </>
  )
}
