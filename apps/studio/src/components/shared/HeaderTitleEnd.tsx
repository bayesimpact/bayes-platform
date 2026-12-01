import { type ReactNode, useContext } from "react"
import { createPortal } from "react-dom"
import { HeaderTitleEndContext } from "./header-title-end-context"

export type HeaderTitleEndProps = {
  children: ReactNode
}

/** Puts an action of a page just after the name the shell's top bar shows. */
export function HeaderTitleEnd({ children }: HeaderTitleEndProps) {
  const slot = useContext(HeaderTitleEndContext)
  return slot ? createPortal(children, slot) : null
}
