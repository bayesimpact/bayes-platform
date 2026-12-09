import { Button } from "@bayes-platform/app-ui/components/button"
import { useIsSidePanelHostOpen } from "@bayes-platform/app-ui/compositions/use-side-panel-host-open"
import { isApplePlatform } from "@bayes-platform/frontend-lib"
import { Trans } from "@lingui/react/macro"
import { SlidersHorizontalIcon } from "lucide-react"
import { ShortcutHint } from "@/components/shared/ShortcutHint"
import { useAgentSettingsPanel } from "../agent-settings-panel-context"
import { SETTINGS_SHORTCUT_KEY } from "./AgentSettingsPanelProvider"

/**
 * The button that opens the agent's settings beside the playground, brings their tab forward when
 * another tab of the side panel is in front, and closes them when they are. It stays pressed
 * while the settings are open, in front or not. It shows the shortcut that does the same, which
 * a screen reader gets as the button's shortcut rather than as part of its name. While the side
 * panel shows, it leaves the bar: the panel's « + » menu opens the settings.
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
      aria-keyshortcuts={`${isApplePlatform() ? "Meta" : "Control"}+${SETTINGS_SHORTCUT_KEY}`}
      onClick={panel.toggle}
    >
      <SlidersHorizontalIcon data-icon="inline-start" aria-hidden />
      <Trans comment="The button that opens the settings of the agent beside the playground">
        Settings
      </Trans>
      <span aria-hidden className="ml-1">
        <ShortcutHint letter={SETTINGS_SHORTCUT_KEY} />
      </span>
    </Button>
  )
}
