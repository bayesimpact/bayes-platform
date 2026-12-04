import { createContext } from "react"

/**
 * The element of the shell's top bar just after the name it shows, where a page puts what acts
 * on what that name stands for, such as the deletion of the conversation on screen.
 */
export const HeaderTitleEndContext = createContext<HTMLElement | null>(null)
