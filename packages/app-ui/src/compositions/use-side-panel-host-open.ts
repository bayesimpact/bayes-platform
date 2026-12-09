import { useContext } from "react"
import { SidePanelHostContext } from "./side-panel-host-context"

/**
 * Whether the side panel shows, with at least one tab: the page's buttons that open its tabs
 * leave the page's bar then, for the panel's « + » menu. `false` where no shell gives a host.
 */
export function useIsSidePanelHostOpen(): boolean {
  const host = useContext(SidePanelHostContext)
  return (host?.tabs.length ?? 0) > 0
}
