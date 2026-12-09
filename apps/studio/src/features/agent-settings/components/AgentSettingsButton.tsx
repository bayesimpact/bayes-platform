import { Button } from "@bayes-platform/app-ui/components/button"
import { useIsSidePanelHostOpen } from "@bayes-platform/app-ui/compositions/use-side-panel-host-open"
import { Trans } from "@lingui/react/macro"
import { SlidersHorizontalIcon } from "lucide-react"
import { useAgentSettingsPanel } from "../agent-settings-panel-context"

/**
 * The button that opens the agent's settings beside the playground, brings their tab forward when
 * another tab of the side panel is in front, and closes them when they are. It stays pressed
 * while the settings are open, in front or not. While the side panel shows, it leaves the bar:
 * the panel's « + » menu opens the settings. The shortcut ⌘J belongs to the whole panel.
 */
export function AgentSettingsButton() {
  const panel = useAgentSettingsPanel()
  const isSidePanelOpen = useIsSidePanelHostOpen()
  // While the side panel shows, the settings open from its « + » menu.
  if (isSidePanelOpen) return null
  return (
    <Button
      variant={panel.isOpen ? "secondary" : "outline"}
      size="sm"
      aria-pressed={panel.isOpen}
      onClick={panel.toggle}
    >
      <SlidersHorizontalIcon data-icon="inline-start" aria-hidden />
      <Trans comment="The button that opens the settings of the agent beside the playground">
        Settings
      </Trans>
    </Button>
  )
}
