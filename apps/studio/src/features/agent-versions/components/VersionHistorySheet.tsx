import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@bayes-platform/app-ui/components/sheet"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { VersionHistoryBrowser } from "./VersionHistoryBrowser"

export type VersionHistorySheetProps = {
  agent: AgentParamsDto
  agentName: string
  /** Whether the person may change the agent, and so act on its versions. */
  canManage: boolean
  /** What the history opens on, while it is open: a revision, or `null` for the newest version. */
  opened: { revision: number | null } | null
  onClose: () => void
}

/**
 * The history of an agent's versions, in a sheet over the page: every version, what each one
 * changed, and what the person does with them (save the draft, choose the version in production,
 * restore, delete), as the Studio of apps/web shows it.
 */
export function VersionHistorySheet({
  agent,
  agentName,
  canManage,
  opened,
  onClose,
}: VersionHistorySheetProps) {
  return (
    <Sheet
      open={opened !== null}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
    >
      <SheetContent
        side="right"
        className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-6xl"
      >
        <SheetHeader className="border-b pr-12">
          <SheetTitle>
            <Trans>Version history</Trans>
          </SheetTitle>
          <SheetDescription>
            <Trans>
              Browse, compare and restore the versions of {agentName}, and choose the one in
              production.
            </Trans>
          </SheetDescription>
        </SheetHeader>
        {opened ? (
          <VersionHistoryBrowser
            agent={agent}
            initialRevision={opened.revision}
            canManage={canManage}
            onClose={onClose}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
