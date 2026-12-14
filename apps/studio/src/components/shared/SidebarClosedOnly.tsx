import type { ReactNode } from "react"
import { useIsSidebarOpen } from "@/hooks/use-is-sidebar-open"

export type SidebarClosedOnlyProps = {
  children: ReactNode
}

/**
 * What shows only while the sidebar is closed: what the open sidebar already shows, such as the
 * agent's name, which the bar above the page then takes over.
 */
export function SidebarClosedOnly({ children }: SidebarClosedOnlyProps) {
  return useIsSidebarOpen() ? null : children
}
