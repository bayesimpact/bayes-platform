import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { useLingui } from "@lingui/react/macro"
import { type ReactNode, useState } from "react"
import { toast } from "sonner"
import { useAgentSettingsPanel } from "@/features/agent-settings"
import { VersionHistoryContext } from "../version-history-context"
import { VersionHistorySheet } from "./VersionHistorySheet"

export type VersionHistoryProviderProps = {
  agent: AgentParamsDto
  agentName: string
  /** Whether the person may change the agent, and so act on its versions. */
  canManage: boolean
  children: ReactNode
}

/**
 * Gives the pages of an agent the history of its versions: `useVersionHistory().show` opens the
 * sheet, which lives here, over whichever page asked.
 *
 * The history saves, restores and discards the draft, which the settings panel edits: it opens
 * once the draft holds everything the panel shows, as in the Studio of apps/web. A change that
 * waits for its pause is saved first, and a change the panel cannot save keeps the history
 * closed, wherever it is asked from.
 */
export function VersionHistoryProvider({
  agent,
  agentName,
  canManage,
  children,
}: VersionHistoryProviderProps) {
  const { t } = useLingui()
  const settingsPanel = useAgentSettingsPanel()
  const [opened, setOpened] = useState<{ revision: number | null } | null>(null)
  const show = (revision?: number) =>
    settingsPanel.settle((hasNothingUnsaved) => {
      if (hasNothingUnsaved) setOpened({ revision: revision ?? null })
      else toast.error(t`Fix the unsaved changes before you manage versions`)
    })
  return (
    <VersionHistoryContext value={{ show }}>
      {children}
      <VersionHistorySheet
        agent={agent}
        agentName={agentName}
        canManage={canManage}
        opened={opened}
        onClose={() => setOpened(null)}
      />
    </VersionHistoryContext>
  )
}
