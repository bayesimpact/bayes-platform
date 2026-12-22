import type { MouseEvent } from "react"
import { useAgentSettingsPanel } from "@/features/agent-settings"
import { agentPathParams, type StudioAgent } from "@/features/agents"

/** Studio is a separate app. A normal click must flush the draft before the full page load.
 * If it cannot be saved, the browser's beforeunload guard asks before discarding it. */
export function useStudioAgentLink(agent: StudioAgent) {
  const { organizationId, projectId, agentId } = agentPathParams(agent)
  const href = `/studio/o/${organizationId}/p/${projectId}/a/${agentId}`
  const settings = useAgentSettingsPanel()
  return {
    href,
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        settings.autosaveRef.current?.isSaved() !== false
      )
        return
      event.preventDefault()
      settings.settle(() => {
        // Let React commit the save status before the browser checks for unsaved changes.
        requestAnimationFrame(() => window.location.assign(href))
      })
    },
  }
}
