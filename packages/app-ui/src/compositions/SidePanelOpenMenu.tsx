import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import type {
  SidePanelOpener,
  SidePanelTab,
} from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useLingui } from "@lingui/react/macro"
import { PlusIcon } from "lucide-react"
import { useRef } from "react"

export type SidePanelOpenMenuProps = {
  openers: SidePanelOpener[]
  /** The panel's tabs, whose openers the menu shows disabled. */
  tabs: SidePanelTab[]
}

/**
 * The « + » button right after the side panel's tabs, and its menu of what the page can open in
 * the panel: each opener's icon, title and shortcut. The menu opens when the pointer rests on
 * the button, as a click or the keyboard opens it. An opener whose tab is open is disabled; the
 * tab it opens comes in front and takes the focus.
 */
export function SidePanelOpenMenu({ openers, tabs }: SidePanelOpenMenuProps) {
  const { t } = useLingui()
  // Whether the menu closes on a choice: the tab it opens takes the focus, not the « + » button.
  const hasChosenRef = useRef(false)
  return (
    <DropdownMenu
      onOpenChange={(isOpen) => {
        if (isOpen) hasChosenRef.current = false
      }}
    >
      <DropdownMenuTrigger
        openOnHover
        delay={150}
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
        finalFocus={() => !hasChosenRef.current}
      >
        {openers.map((opener) => (
          <DropdownMenuItem
            key={opener.id}
            disabled={tabs.some((tab) => tab.id === opener.id)}
            onClick={() => {
              hasChosenRef.current = true
              opener.open()
            }}
          >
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
