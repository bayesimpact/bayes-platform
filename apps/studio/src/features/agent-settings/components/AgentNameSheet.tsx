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
 * it closes with it, by its button or by a step back in the browser, as the browser does before
 * a reload.
 */
export function AgentNameSheet({ agent, agentName }: AgentNameSheetProps) {
  const navigate = useNavigate()
  const isOpen = useSearch({ strict: false, select: (search) => search.rename === true })
  const [draft, setDraft] = useState<string | undefined>(undefined)
  const [isAskingToClose, setIsAskingToClose] = useState(false)
  const closeNow = () => {
    setDraft(undefined)
    setIsAskingToClose(false)
    // The person chose to drop the name typed, which the blocker below would ask about again.
    void navigate({
      to: ".",
      search: (previous) => ({ ...previous, rename: undefined }),
      ignoreBlocker: true,
    })
  }
  const close = () => (draft === undefined ? closeNow() : setIsAskingToClose(true))
  // A step back in the browser, or a link, takes the sheet away with the name typed: it asks
  // first, as the browser does before a reload.
  const blocker = useBlocker({
    shouldBlockFn: ({ next }) =>
      draft !== undefined &&
      (!("agentId" in next.params) ||
        next.params.agentId !== agent.agentId ||
        !("rename" in next.search && next.search.rename === true)),
    enableBeforeUnload: () => draft !== undefined,
    disabled: !isOpen,
    withResolver: true,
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
        isOpen={isAskingToClose || blocker.status === "blocked"}
        onOpenChange={(isNowOpen) => {
          if (isNowOpen) return
          setIsAskingToClose(false)
          blocker.reset?.()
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
        onConfirm={() => {
          if (blocker.status !== "blocked") return closeNow()
          // The navigation the person started goes on, without the name they typed.
          setDraft(undefined)
          blocker.proceed()
        }}
      />
    </>
  )
}
