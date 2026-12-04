import { createContext } from "react"

/**
 * The element in the middle of the shell's top bar, between the name it shows and the page's
 * actions, where a page puts what names the page itself, such as the tag of the playground.
 */
export const HeaderCenterContext = createContext<HTMLElement | null>(null)
