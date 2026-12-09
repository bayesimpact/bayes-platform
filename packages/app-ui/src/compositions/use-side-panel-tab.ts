import { useContext } from "react"
import { SidePanelHostContext } from "./side-panel-host-context"

/**
 * What the owner of a side panel tab knows of it: whether the tab is open, whether it is in
 * front, and how to bring it forward. `null` where no shell provides a host.
 */
export function useSidePanelTabState(id: string) {
  const host = useContext(SidePanelHostContext)
  if (!host) return null
  return {
    isOpen: host.tabs.some((tab) => tab.id === id),
    isActive: host.activeTabId === id,
    activate: () => host.activate(id),
  }
}
