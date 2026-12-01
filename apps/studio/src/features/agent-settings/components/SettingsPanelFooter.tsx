import { Button } from "@bayes-platform/app-ui/components/button"
import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { HistoryIcon } from "lucide-react"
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
 * its changes stand, the version in production, and the way to the history of its versions.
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
      <div className="flex flex-wrap items-center gap-2">
        <ProductionVersionButton production={production} onShowVersions={onShowVersions} />
        <Button type="button" variant="outline" size="sm" onClick={() => onShowVersions()}>
          <HistoryIcon aria-hidden />
          <Trans>Manage versions</Trans>
        </Button>
      </div>
    </div>
  )
}
