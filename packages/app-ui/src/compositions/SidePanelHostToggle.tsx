import { Button } from "@bayes-platform/app-ui/components/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import { ariaKeyShortcutsOf, ShortcutKeys } from "@bayes-platform/app-ui/compositions/ShortcutKeys"
import { SidePanelHostContext } from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useLingui } from "@lingui/react/macro"
import { PanelRightIcon } from "lucide-react"
import { useContext } from "react"

/**
 * The one button of the page's bar that opens and closes the side panel, as in OpenCode. Its
 * tooltip says what a click will do and names the keys of its shortcut, as the sidebar's button
 * does. It opens the panel on the tab that was in front last, else on the first thing the page
 * can open; the panel's « + » menu opens the others. A page with nothing to open in the panel
 * shows no button, and neither does a shell without a host.
 */
export function SidePanelHostToggle() {
  const { t } = useLingui()
  const host = useContext(SidePanelHostContext)
  if (!host || (host.tabs.length === 0 && host.openers.length === 0)) return null
  const isOpen = host.tabs.length > 0
  const { shortcutKey } = host
  const action = isOpen ? t`Hide the side panel` : t`Show the side panel`
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={action}
            aria-keyshortcuts={shortcutKey ? ariaKeyShortcutsOf(shortcutKey) : undefined}
            onClick={() => host.toggle()}
          />
        }
      >
        <PanelRightIcon aria-hidden />
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end" className="flex items-center gap-2">
        {action}
        {shortcutKey ? <ShortcutKeys letter={shortcutKey} /> : null}
      </TooltipContent>
    </Tooltip>
  )
}
