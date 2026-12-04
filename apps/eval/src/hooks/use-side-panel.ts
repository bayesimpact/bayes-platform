import { useMediaQuery, useStoredFlag } from "@bayes-platform/frontend-lib"
import { useState } from "react"

/** Tailwind's `lg`, from which a side panel docks beside the page. */
const DOCKED_QUERY = "(min-width: 64rem)"

/**
 * A side panel the page shows from the start where it has room beside it, and that the person
 * opens and closes. Their choice then holds, whatever the window's width, and this device keeps
 * it under `storageKey` for the next pages of the same kind.
 */
export function useSidePanel(storageKey: string) {
  const hasRoom = useMediaQuery(DOCKED_QUERY)
  const [choice, storeChoice] = useStoredFlag(storageKey)
  // Whether the person opened the panel on this page: a panel kept open from before does not
  // take the focus either.
  const [isOpenedHere, setIsOpenedHere] = useState(false)
  const isOpen = choice ?? hasRoom
  return {
    isOpen,
    /**
     * A panel the person opened takes the focus; one the page shows from the start does not,
     * unless it covers the page (`SidePanel`).
     */
    takesFocus: isOpenedHere,
    toggle: () => {
      setIsOpenedHere(!isOpen)
      storeChoice(!isOpen)
    },
    close: () => {
      setIsOpenedHere(false)
      storeChoice(false)
    },
  }
}
