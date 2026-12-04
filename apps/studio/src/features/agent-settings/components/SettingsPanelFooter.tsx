import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import type { SaveState } from "../hooks/use-autosaved-settings"
import { ProductionVersionButton } from "./ProductionVersionButton"
import { SaveStatus } from "./SaveStatus"

export type SettingsPanelFooterProps = {
  /** Where the panel stands with its changes: `null` for a person who may not change the agent. */
  state: SaveState | null
  /** The version the panel edits. */
  version: AgentVersionOutputDto
  /** The version in production, or `undefined` for an agent never saved. */
  production: AgentVersionOutputDto | undefined
  onRetry?: () => void
  onShowVersions: (revision?: number) => void
}

/**
 * The foot of the settings panel, which holds what concerns the whole agent, not one tab: where
 * its changes stand and the version in production. Both open the history of its versions.
 */
export function SettingsPanelFooter({
  state,
  version,
  production,
  onRetry,
  onShowVersions,
}: SettingsPanelFooterProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      {state ? (
        <SaveStatus
          state={state}
          version={version}
          onRetry={onRetry}
          onShowVersions={() => onShowVersions()}
        />
      ) : (
        <span />
      )}
      <ProductionVersionButton production={production} onShowVersions={onShowVersions} />
    </div>
  )
}
