import { createContext } from "react"

/**
 * How a `SidePanel` folds the app's sidebar when the page beside it has too little room. The
 * shell of an app provides it, to fold the sidebar for the visit alone: the device keeps the
 * open or hidden state the person chose, never this fold. Without a provider, the panel folds
 * the sidebar as the person's toggle does.
 */
export const SidebarFoldContext = createContext<(() => void) | null>(null)
