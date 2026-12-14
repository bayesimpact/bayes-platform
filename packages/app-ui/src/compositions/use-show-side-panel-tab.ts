import { SidePanelHostContext } from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import { useContext } from "react"

/**
 * What an owner calls where the person picks what its tab shows, such as another document of a
 * list in the tab that shows one at a time: the tab comes in front and takes the focus, though
 * its panel keeps its place, and its active state, as it mounts again for the new pick. Call it
 * with the panel's `id`, beside the state change that shows the pick. A tab not open yet opens
 * in front as its panel mounts. Without a host, it does nothing.
 */
export function useShowSidePanelTab(): (id: string) => void {
  const host = useContext(SidePanelHostContext)
  return (id) => host?.show(id)
}
