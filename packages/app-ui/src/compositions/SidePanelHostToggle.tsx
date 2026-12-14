import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { ariaKeyShortcutsOf, ShortcutKeys } from "@bayes-platform/app-ui/compositions/ShortcutKeys"
import { SidePanelOpenerItem } from "@bayes-platform/app-ui/compositions/SidePanelOpenerItem"
import {
  SIDE_PANEL_MENU_HOVER_DELAY,
  SidePanelHostContext,
} from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useLingui } from "@lingui/react/macro"
import { PanelRightIcon } from "lucide-react"
import { useContext, useState } from "react"

/**
 * The one button of the page's bar that shows the side panel, as in OpenCode. A click, or the
 * keyboard, opens the panel on the tab that was in front last, else on the page's default
 * opener. The pointer that rests on it opens a menu: the same line with the keys of its
 * shortcut, then each tab the page can open in the panel, which opens the panel on it. While the
 * panel shows, the button leaves: the panel's own row closes it, as the shortcut does, and the
 * focus comes back to the button when it had nowhere else to go. A page with nothing to open in
 * the panel shows no button, and neither does a shell without a host.
 *
 * To assistive technologies it is a plain button, whose press shows the panel: its menu opens
 * only for the pointer that rests on it, and the keyboard reaches the same openers by the
 * panel's « + » button.
 */
export function SidePanelHostToggle() {
  const { t } = useLingui()
  const host = useContext(SidePanelHostContext)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  if (!host || host.tabs.length > 0 || host.openers.length === 0) return null
  // Apart from the host: the compiler takes what a `ref` receives for a ref, and its owner too.
  const { shortcutKey, openers, setBarButton } = host
  const action = t`Show the side panel`
  return (
    <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
      <DropdownMenuTrigger
        openOnHover
        delay={SIDE_PANEL_MENU_HOVER_DELAY}
        onClick={(event) => {
          // A click shows the panel, the pointer's and the keyboard's: only the hover opens the menu.
          event.preventBaseUIHandler()
          setIsMenuOpen(false)
          host.toggle()
        }}
        // Base UI names it a menu button; what a press does is show the panel.
        aria-haspopup={false}
        aria-expanded={undefined}
        aria-controls={undefined}
        render={
          <Button
            ref={setBarButton}
            variant="outline"
            size="icon-sm"
            aria-label={action}
            aria-keyshortcuts={shortcutKey ? ariaKeyShortcutsOf(shortcutKey) : undefined}
          />
        }
      >
        <PanelRightIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-56">
        <SidePanelOpenerItem
          icon={<PanelRightIcon aria-hidden />}
          title={action}
          shortcut={shortcutKey ? <ShortcutKeys letter={shortcutKey} /> : null}
          onClick={() => host.toggle()}
        />
        <DropdownMenuSeparator />
        {openers.map((opener) => (
          <SidePanelOpenerItem
            key={opener.id}
            icon={opener.icon}
            title={opener.title}
            shortcut={opener.shortcut}
            onClick={() => opener.open()}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
