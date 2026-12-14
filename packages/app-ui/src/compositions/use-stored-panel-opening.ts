import { useMediaQuery, useStoredFlag } from "@bayes-platform/frontend-lib"
import { useState } from "react"

/** A media query no window matches: the room of a page that gives none. */
const NO_ROOM_QUERY = "not all"

/** What the panel does by itself, decided once the page is ready. */
type OpeningByItself = "open" | "closed" | "followsRoom"

/**
 * What the panel does by itself on a page that is ready: nothing on a page with nothing to show,
 * else as the person left it, else as the window's room says.
 */
function openingByItselfOf(storedChoice: boolean | null, hasContent: boolean): OpeningByItself {
  if (!hasContent) return "closed"
  if (storedChoice === null) return "followsRoom"
  return storedChoice ? "open" : "closed"
}

export type StoredPanelOpeningOptions = {
  /** Where this device keeps whether the person left the panel open or closed. */
  storageKey: string
  /**
   * The media query of a window with room for the panel beside the page, such as Tailwind's
   * `lg`: while the person never chose, the panel shows there by itself, and follows the window
   * as it changes. Without it, only the stored choice opens the panel by itself.
   */
  roomQuery?: string
  /**
   * Whether the page knows what it shows in the panel, such as once its data came: nothing
   * opens by itself before. What the panel does by itself is decided then, once. Ready by
   * default.
   */
  isReady?: boolean
  /**
   * Whether the page has something to show in the panel when it is ready: one with nothing
   * opens nothing by itself, even once something comes later. True by default.
   */
  hasContent?: boolean
}

/**
 * Whether a side panel shows, as this device keeps it: a panel the person left open shows again,
 * and one they closed stays closed, whatever the window's width; while they never chose, it shows
 * where the window has room for it (`roomQuery`). A panel that shows by itself leaves the focus
 * on the page (`SidePanel` gives it the focus all the same where it covers the page); one the
 * person opens takes it. `open` and `close` keep the person's choice, for the next pages that
 * use the same key.
 */
export function useStoredPanelOpening({
  storageKey,
  roomQuery,
  isReady = true,
  hasContent = true,
}: StoredPanelOpeningOptions) {
  const isRoomy = useMediaQuery(roomQuery ?? NO_ROOM_QUERY)
  const hasRoom = roomQuery !== undefined && isRoomy
  const [storedChoice, storeChoice] = useStoredFlag(storageKey)
  // What the panel does by itself, decided once the page is ready: content that comes or goes
  // later neither opens nor closes it.
  const [byItself, setByItself] = useState<OpeningByItself | null>(null)
  // Adjusted while rendering, as React advises for a state that follows the page's data.
  if (byItself === null && isReady) {
    setByItself(openingByItselfOf(storedChoice, hasContent))
  }
  // The person's choice on this page, which wins over what the panel does by itself.
  const [choiceHere, setChoiceHere] = useState<boolean | null>(null)
  const isOpenByItself = byItself === "open" || (byItself === "followsRoom" && hasRoom)
  const isOpen = choiceHere ?? isOpenByItself
  return {
    isOpen,
    /** Whether the person opened the panel on this page: one that shows by itself does not. */
    takesFocus: choiceHere === true,
    /** Opens the panel, which takes the focus, and keeps it open on this device. */
    open: () => {
      setChoiceHere(true)
      storeChoice(true)
    },
    /**
     * Closes the panel, and keeps it closed on this device. A panel that does not show keeps the
     * stored choice: a page may close it as it opens its own, which says nothing of the person's.
     */
    close: () => {
      if (!isOpen) return
      setChoiceHere(false)
      storeChoice(false)
    },
  }
}
