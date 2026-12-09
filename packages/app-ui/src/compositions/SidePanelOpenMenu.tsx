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
import { useRef, useState } from "react"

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
  // Whether the menu closes on a choice: the tab it opens takes the focus, not the « + » button.
  const hasChosenRef = useRef(false)
  const closedOpeners = openers.filter((opener) => !tabs.some((tab) => tab.id === opener.id))
  return (
    <DropdownMenu
      open={isOpen}
      onOpenChange={(next) => {
        if (next) hasChosenRef.current = false
        setIsOpen(next)
      }}
    >
      <DropdownMenuTrigger
        openOnHover
        delay={150}
        onClick={(event) => {
          // A click of the pointer opens the menu, or keeps open the one its hover opened. The
          // keyboard's, whose `detail` is 0, opens and closes it as usual.
          if (event.detail === 0) return
          event.preventBaseUIHandler()
          hasChosenRef.current = false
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
        finalFocus={() => !hasChosenRef.current}
      >
        {closedOpeners.map((opener) => (
          <DropdownMenuItem
            key={opener.id}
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
