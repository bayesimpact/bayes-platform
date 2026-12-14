import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { SidePanelOpenerItem } from "@bayes-platform/app-ui/compositions/SidePanelOpenerItem"
import {
  SIDE_PANEL_MENU_HOVER_DELAY,
  type SidePanelOpener,
  type SidePanelTab,
} from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useFocusAfterChoice } from "@bayes-platform/app-ui/compositions/use-focus-after-choice"
import { useLingui } from "@lingui/react/macro"
import { PlusIcon } from "lucide-react"
import { useState } from "react"

export type SidePanelOpenMenuProps = {
  openers: SidePanelOpener[]
  /** The panel's tabs, whose openers the menu leaves out. */
  tabs: SidePanelTab[]
}

/**
 * The « + » button right after the side panel's tabs, and its menu of what the page can open in
 * the panel and is not open yet: each opener's icon, title and shortcut. The menu opens when the
 * pointer rests on the button, and a click keeps it open, so it never closes under the pointer
 * that reached for it; the keyboard opens and closes it. The tab an opener opens comes in front
 * and takes the focus.
 */
export function SidePanelOpenMenu({ openers, tabs }: SidePanelOpenMenuProps) {
  const { t } = useLingui()
  const [isOpen, setIsOpen] = useState(false)
  // The tab a choice opens takes the focus, not the « + » button.
  const focusAfterChoice = useFocusAfterChoice()
  const closedOpeners = openers.filter((opener) => !tabs.some((tab) => tab.id === opener.id))
  return (
    <DropdownMenu
      open={isOpen}
      onOpenChange={(next) => {
        if (next) focusAfterChoice.onMenuOpen()
        setIsOpen(next)
      }}
    >
      <DropdownMenuTrigger
        openOnHover
        delay={SIDE_PANEL_MENU_HOVER_DELAY}
        onClick={(event) => {
          // A click of the pointer opens the menu, or keeps open the one its hover opened. The
          // keyboard's, whose `detail` is 0, opens and closes it as usual.
          if (event.detail === 0) return
          event.preventBaseUIHandler()
          focusAfterChoice.onMenuOpen()
          setIsOpen(true)
        }}
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t({
              message: "Open in the panel",
              comment:
                "The button at the end of the side panel's tabs, whose menu lists what the page can open in the panel",
            })}
          />
        }
      >
        <PlusIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-auto"
        finalFocus={focusAfterChoice.finalFocus}
      >
        {closedOpeners.map((opener) => (
          <SidePanelOpenerItem
            key={opener.id}
            icon={opener.icon}
            title={opener.title}
            shortcut={opener.shortcut}
            onClick={() => {
              focusAfterChoice.onChoice()
              opener.open()
            }}
          />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
