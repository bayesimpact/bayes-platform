import { useEffect, useState } from "react"

/**
 * The width of an element, in pixels, which follows its layout: 0 until it is measured. The
 * caller gives `ref` to the element. A chart drawn in SVG reads it to lay its marks out at their
 * real size, where a stretched drawing would bend its texts.
 */
export function useElementWidth<TElement extends Element>() {
  const [element, setElement] = useState<TElement | null>(null)
  const [width, setWidth] = useState(0)

  // Syncs with the size of the element, which the layout sets outside React.
  useEffect(() => {
    if (!element) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])

  return { ref: setElement, width }
}
