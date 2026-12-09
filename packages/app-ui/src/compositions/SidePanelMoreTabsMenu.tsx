import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import type { SidePanelTab } from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useLingui } from "@lingui/react/macro"
import { ChevronDownIcon } from "lucide-react"
import { useRef } from "react"

export type SidePanelMoreTabsMenuProps = {
  /** The tabs the row has no room for, in their order. */
  tabs: SidePanelTab[]
  /** Brings a tab forward, into the row, with the focus on it. */
  onChoose: (id: string) => void
}

/**
 * The « More tabs » button just after the tabs of the side panel's row, as in Claude Desktop, and
 * its menu of the tabs the row has no room for, each by its title. The one the person picks comes
 * in front, in the row, and takes the focus. A tab closes once in front, by its own button.
 */
export function SidePanelMoreTabsMenu({ tabs, onChoose }: SidePanelMoreTabsMenuProps) {
  const { t } = useLingui()
  // Whether the menu closes on a choice: the tab it brings forward takes the focus, not the button.
  const hasChosenRef = useRef(false)
  const label = t({
    message: "More tabs",
    comment:
      "The button after the side panel's tabs, whose menu lists the tabs the row has no room for",
  })
  return (
    <DropdownMenu
      onOpenChange={(isOpen) => {
        if (isOpen) hasChosenRef.current = false
      }}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon-sm" aria-label={label} className="shrink-0" />
              }
            />
          }
        >
          <ChevronDownIcon aria-hidden />
        </TooltipTrigger>
        <TooltipContent side="bottom">{label}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent
        align="start"
        className="w-auto max-w-72"
        finalFocus={() => !hasChosenRef.current}
      >
        {tabs.map((tab) => (
          <DropdownMenuItem
            key={tab.id}
            onClick={() => {
              hasChosenRef.current = true
              onChoose(tab.id)
            }}
          >
            <span className="truncate">{tab.title}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
