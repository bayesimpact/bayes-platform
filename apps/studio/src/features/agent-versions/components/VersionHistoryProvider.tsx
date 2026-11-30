import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { type ReactNode, useState } from "react"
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
 */
export function VersionHistoryProvider({
  agent,
  agentName,
  canManage,
  children,
}: VersionHistoryProviderProps) {
  const [opened, setOpened] = useState<{ revision: number | null } | null>(null)
  return (
    <VersionHistoryContext
      value={{ show: (revision) => setOpened({ revision: revision ?? null }) }}
    >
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
