import { ButtonGroup } from "@bayes-platform/app-ui/components/button-group"
import type { ReactNode } from "react"
import { useIsPhone } from "@/hooks/use-is-phone"

export type SidePanelButtonsProps = {
  /** The buttons of the bar that open a tab of the side panel: memory, forms, settings. */
  children: ReactNode
}

/**
 * The buttons of the top bar that open the side panel's tabs, joined in one group at the end of
 * the bar, after the page's other actions. Each leaves the bar while the panel shows, and the
 * empty group with them. At phone width the shell lists the page's actions in a menu, one per
 * line, so they are not joined there.
 */
export function SidePanelButtons({ children }: SidePanelButtonsProps) {
  const isPhone = useIsPhone()
  if (isPhone) return children
  return <ButtonGroup className="empty:hidden">{children}</ButtonGroup>
}
