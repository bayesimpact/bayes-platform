import { useRef } from "react"

/**
 * Where the focus goes once a menu of the side panel closes: back to its button, unless the
 * person chose an item, whose tab then takes the focus.
 */
export function useFocusAfterChoice() {
  // Whether the menu closes on a choice, read as it closes.
  const hasChosenRef = useRef(false)
  return {
    /** Called as the menu opens: no item is chosen yet. */
    onMenuOpen: () => {
      hasChosenRef.current = false
    },
    /** Called as the person chooses an item. */
    onChoice: () => {
      hasChosenRef.current = true
    },
    /** The menu's `finalFocus`: its button, unless the person chose an item. */
    finalFocus: () => !hasChosenRef.current,
  }
}
