import {
  DropdownMenuItem,
  DropdownMenuShortcut,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import type { ReactNode } from "react"

export type SidePanelOpenerItemProps = {
  icon?: ReactNode
  title: ReactNode
  /** The keys that do the same from anywhere on the page, shown at the end of the line. */
  shortcut?: ReactNode
  onClick: () => void
}

/** A line of a menu of the side panel that opens something in it: its icon, title and shortcut. */
export function SidePanelOpenerItem({ icon, title, shortcut, onClick }: SidePanelOpenerItemProps) {
  return (
    <DropdownMenuItem onClick={onClick}>
      {icon}
      {title}
      {shortcut ? <DropdownMenuShortcut className="pl-4">{shortcut}</DropdownMenuShortcut> : null}
    </DropdownMenuItem>
  )
}
