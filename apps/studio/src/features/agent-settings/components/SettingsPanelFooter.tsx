import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import type { SaveState } from "../hooks/use-autosaved-settings"
import { SaveStatus } from "./SaveStatus"

export type SettingsPanelFooterProps = {
  /** Where the panel stands with its changes: `null` for a person who may not change the agent. */
  state: SaveState | null
  /** The version the panel edits. */
  version: AgentVersionOutputDto
  onRetry?: () => void
  onShowVersions: (revision?: number) => void
}

/**
 * The foot of the settings panel, which holds what concerns the whole agent, not one tab: where
 * its changes stand, which opens the history of its versions.
 */
export function SettingsPanelFooter({
  state,
  version,
  onRetry,
  onShowVersions,
}: SettingsPanelFooterProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {state ? (
        <SaveStatus
          state={state}
          version={version}
          onRetry={onRetry}
          onShowVersions={() => onShowVersions()}
        />
      ) : null}
    </div>
  )
}
