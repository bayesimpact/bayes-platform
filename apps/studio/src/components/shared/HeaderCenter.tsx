import { type ReactNode, useContext } from "react"
import { createPortal } from "react-dom"
import { HeaderCenterContext } from "./header-center-context"

export type HeaderCenterProps = {
  children: ReactNode
}

/** Puts what names a page in the middle of the shell's top bar, between its name and its actions. */
export function HeaderCenter({ children }: HeaderCenterProps) {
  const slot = useContext(HeaderCenterContext)
  return slot ? createPortal(children, slot) : null
}
