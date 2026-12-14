import { type ReactNode, useContext } from "react"
import { createPortal } from "react-dom"
import { HeaderStartContext } from "./header-start-context"

export type HeaderStartProps = {
  children: ReactNode
}

/** Puts what names a page at the start of the shell's top bar, just after the sidebar's button. */
export function HeaderStart({ children }: HeaderStartProps) {
  const slot = useContext(HeaderStartContext)
  return slot ? createPortal(children, slot) : null
}
