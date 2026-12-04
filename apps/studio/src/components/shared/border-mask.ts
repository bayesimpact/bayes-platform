import type { CSSProperties } from "react"

/**
 * Leaves of an element only a ring the width of its padding, along its border: the two masks
 * cancel each other over its content. An effect drawn as the element's background then shows on
 * the border alone, and follows rounded corners. No Tailwind class says this.
 */
export function borderMaskOf(borderWidthInPixels: number): CSSProperties {
  return {
    padding: borderWidthInPixels,
    mask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
    WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
    maskComposite: "exclude",
    WebkitMaskComposite: "xor",
  }
}
