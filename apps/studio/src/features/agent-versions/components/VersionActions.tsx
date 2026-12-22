import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { useAgentSettingsPanel } from "@/features/agent-settings"
import type { VersionComparison } from "../version-comparison"
import { DeleteVersionButton } from "./DeleteVersionButton"
import { RestoreVersionButton } from "./RestoreVersionButton"
import { SaveVersionButton } from "./SaveVersionButton"
import { SetProductionButton } from "./SetProductionButton"

export type VersionActionsProps = {
  agent: AgentParamsDto
  comparison: VersionComparison
  /** Whether the person may change the agent, and so act on its versions. */
  canManage: boolean
  /** Closes the history, once a version went in production. */
  onClose: () => void
}

/**
 * What a person who may change the agent does with the version shown, as in the Studio of
 * apps/web: the draft is discarded or saved as a version; a saved version is deleted, put in
 * production or restored. The API checks each action's own permission.
 */
export function VersionActions({ agent, comparison, canManage, onClose }: VersionActionsProps) {
  const settingsPanel = useAgentSettingsPanel()
  const { shown, isLatest, deleteBlocker, production } = comparison
  // The settings panel edits the draft from what it opened with: once the draft is replaced, it
  // closes. The full page stays open and reloads the form.
  const handleDraftReplaced = settingsPanel.onDraftReplaced
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canManage ? (
        <DeleteVersionButton
          agent={agent}
          revision={shown.revision}
          isDraft={shown.isDraft}
          blocker={deleteBlocker}
          onDraftDiscarded={handleDraftReplaced}
        />
      ) : null}
      {shown.isDraft ? (
        canManage ? (
          <SaveVersionButton
            agent={agent}
            draft={shown}
            productionRevision={production?.revision}
          />
        ) : null
      ) : (
        <>
          {canManage && !shown.isProduction ? (
            <SetProductionButton
              agent={agent}
              revision={shown.revision}
              productionRevision={production?.revision}
              onDone={onClose}
            />
          ) : null}
          {canManage ? (
            <RestoreVersionButton
              agent={agent}
              revision={shown.revision}
              isLatest={isLatest}
              onRestored={handleDraftReplaced}
            />
          ) : null}
        </>
      )}
    </div>
  )
}
