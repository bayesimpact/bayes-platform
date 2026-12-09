import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { ariaKeyShortcutsOf, ShortcutKeys } from "@bayes-platform/app-ui/compositions/ShortcutKeys"
import { SidePanelHostContext } from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useLingui } from "@lingui/react/macro"
import { PanelRightIcon } from "lucide-react"
import { useContext, useState } from "react"

/**
 * The one button of the page's bar that shows the side panel, as in OpenCode. A click, or the
 * keyboard, opens the panel on the tab that was in front last, else on the page's default
 * opener. The pointer that rests on it opens a menu: the same line with the keys of its
 * shortcut, then each tab the page can open in the panel, which opens the panel on it. While the
 * panel shows, the button leaves: the panel's own row closes it, as the shortcut does. A page
 * with nothing to open in the panel shows no button, and neither does a shell without a host.
 */
export function SidePanelHostToggle() {
  const { t } = useLingui()
  const host = useContext(SidePanelHostContext)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  if (!host || host.tabs.length > 0 || host.openers.length === 0) return null
  const { shortcutKey } = host
  const action = t`Show the side panel`
  return (
    <DropdownMenu open={isMenuOpen} onOpenChange={setIsMenuOpen}>
      <DropdownMenuTrigger
        openOnHover
        delay={150}
        onClick={(event) => {
          // A click shows the panel, the pointer's and the keyboard's: only the hover opens the menu.
          event.preventBaseUIHandler()
          setIsMenuOpen(false)
          host.toggle()
        }}
        render={
          <Button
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
        <DropdownMenuItem onClick={() => host.toggle()}>
          <PanelRightIcon aria-hidden />
          {action}
          {shortcutKey ? (
            <DropdownMenuShortcut className="pl-4">
              <ShortcutKeys letter={shortcutKey} />
            </DropdownMenuShortcut>
          ) : null}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {host.openers.map((opener) => (
          <DropdownMenuItem key={opener.id} onClick={() => opener.open()}>
            {opener.icon}
            {opener.title}
            {opener.shortcut ? (
              <DropdownMenuShortcut className="pl-4">{opener.shortcut}</DropdownMenuShortcut>
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
