import { useEffect, useState } from "react"

/**
 * Says whether a scrolling element hides content below what it shows. Give `ref` to the element
 * that scrolls.
 */
export function useScrollEdges(): {
  hasMoreBelow: boolean
  ref: (element: HTMLElement | null) => void
} {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [hasMoreBelow, setHasMoreBelow] = useState(false)

  // Subscribes to the DOM: the scroll position, and the sizes of the element and of its content.
  useEffect(() => {
    if (!element) return
    const update = () =>
      setHasMoreBelow(element.scrollTop + element.clientHeight < element.scrollHeight - 1)
    update()
    element.addEventListener("scroll", update, { passive: true })
    // The content grows without a scroll event, when an entry opens its sub-menu for example.
    const sizes = new ResizeObserver(update)
    const observeSizes = () => {
      sizes.disconnect()
      sizes.observe(element)
      for (const child of element.children) sizes.observe(child)
    }
    observeSizes()
    // A child added or removed later is watched too.
    const children = new MutationObserver(() => {
      observeSizes()
      update()
    })
    children.observe(element, { childList: true })
    return () => {
      element.removeEventListener("scroll", update)
      sizes.disconnect()
      children.disconnect()
    }
  }, [element])

  return { hasMoreBelow, ref: setElement }
}
