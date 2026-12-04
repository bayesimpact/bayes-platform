import { createContext } from "react"

/**
 * The element of the shell's top bar just after the button of the sidebar, where a page puts
 * what names the page itself, such as the tag of the playground.
 */
export const HeaderStartContext = createContext<HTMLElement | null>(null)
