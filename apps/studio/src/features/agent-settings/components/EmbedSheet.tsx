import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@bayes-platform/app-ui/components/sheet"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useBlocker, useNavigate, useSearch } from "@tanstack/react-router"
import { useState } from "react"
import { ConfirmDialog } from "@/components/shared/ConfirmDialog"
import type { EmbedFormValues } from "../embed-form"
import { EmbedSettings } from "./EmbedSettings"

export type EmbedSheetProps = {
  agent: AgentParamsDto
  agentName: string
  /** A person who may not change the agent reads how it is embedded, every field off. */
  isDisabled: boolean
}

/**
 * How the agent is embedded outside the platform, in a sheet over the page, which the sidebar
 * opens (`embed` in the URL). Its settings apply at once, in production too, so nothing saves
 * by itself: the sheet keeps what the person changed and did not save, and asks before it
 * closes with it, as the browser does before a reload.
 */
export function EmbedSheet({ agent, agentName, isDisabled }: EmbedSheetProps) {
  const navigate = useNavigate()
  const isOpen = useSearch({ strict: false, select: (search) => search.embed === true })
  const [draft, setDraft] = useState<EmbedFormValues | undefined>(undefined)
  const [isAskingToClose, setIsAskingToClose] = useState(false)
  const closeNow = () => {
    setDraft(undefined)
    setIsAskingToClose(false)
    void navigate({
      to: ".",
      search: (previous) => ({ ...previous, embed: undefined }),
      ignoreBlocker: true,
    })
  }
  const close = () => (draft === undefined ? closeNow() : setIsAskingToClose(true))
  // A step back in the browser, or a link, takes the sheet away with the unsaved changes: it asks
  // first, as the browser does before a reload.
  const blocker = useBlocker({
    shouldBlockFn: ({ next }) =>
      draft !== undefined &&
      (!("agentId" in next.params) ||
        next.params.agentId !== agent.agentId ||
        !("embed" in next.search && next.search.embed === true)),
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
        <SheetContent
          side="right"
          className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
        >
          <SheetHeader className="border-b pr-12">
            <SheetTitle>
              <Trans comment="The title of the sheet of how an agent is embedded outside the platform">
                Embed
              </Trans>
            </SheetTitle>
            <SheetDescription>
              <Trans>How {agentName} is used outside the platform.</Trans>
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
            {isOpen ? (
              <EmbedSettings
                agent={agent}
                agentName={agentName}
                draft={draft}
                onDraftChange={setDraft}
                isDisabled={isDisabled}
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
          // The navigation the person started goes on, without the changes.
          setDraft(undefined)
          blocker.proceed()
        }}
      />
    </>
  )
}
