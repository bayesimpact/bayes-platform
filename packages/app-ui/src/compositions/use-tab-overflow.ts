import { visibleTabIdsOf } from "@bayes-platform/app-ui/compositions/tab-overflow"
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react"

/** The width of the « More tabs » button, `icon-sm` of `Button`. */
const MORE_BUTTON_SIZE_IN_PIXELS = 28

type RowLayout = {
  /** The room the tabs have, in pixels: 0 for a row the layout does not measure. */
  availableWidth: number
  gap: number
  moreButtonWidth: number
  /** The width of each tab measured, by its id. */
  tabWidths: ReadonlyMap<string, number>
}

const UNMEASURED: RowLayout = {
  availableWidth: 0,
  gap: 0,
  moreButtonWidth: 0,
  tabWidths: new Map(),
}

/** A length of a computed style in pixels, 0 where the style holds none. */
const pixelsOf = (value: string) => Number.parseFloat(value) || 0

const isSameLayout = (first: RowLayout, second: RowLayout) =>
  first.availableWidth === second.availableWidth &&
  first.gap === second.gap &&
  first.moreButtonWidth === second.moreButtonWidth &&
  first.tabWidths.size === second.tabWidths.size &&
  [...first.tabWidths].every(([id, width]) => second.tabWidths.get(id) === width)

/**
 * The tabs the side panel's row shows, of `tabIds` in their order: the ones that fit, the tab in
 * front always among them (`visibleTabIdsOf`). The row is the element `areaRef` gets, which holds
 * the tab list, then the « More tabs » button, then what keeps its own room and carries
 * `data-side-panel-reserved`; each tab's element carries its id in `data-side-panel-tab`. A tab the row has not measured yet shows, for the next measure; a row
 * the layout does not measure, as the tests' is not, shows every tab.
 */
export function useTabOverflow(tabIds: string[], activeTabId: string | null) {
  const areaRef = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<RowLayout>(UNMEASURED)

  const measure = useEffectEvent(() => {
    const area = areaRef.current
    const list = area?.querySelector('[role="tablist"]')
    if (!area || !(list instanceof HTMLElement)) return
    const listStyle = getComputedStyle(list)
    const shownWidths = new Map<string, number>()
    for (const tab of list.querySelectorAll("[data-side-panel-tab]")) {
      const id = tab.getAttribute("data-side-panel-tab")
      if (id !== null) shownWidths.set(id, tab.getBoundingClientRect().width)
    }
    const areaGap = pixelsOf(getComputedStyle(area).columnGap)
    // What the row holds after the tabs, such as the « + » menu, keeps its room.
    const reservedWidth = [...area.querySelectorAll("[data-side-panel-reserved]")].reduce(
      (total, element) => total + element.getBoundingClientRect().width + areaGap,
      0,
    )
    const areaWidth = area.getBoundingClientRect().width - reservedWidth
    setLayout((previous) => {
      // A hidden tab keeps the width it had when it showed.
      const tabWidths = new Map<string, number>()
      for (const id of tabIds) {
        const width = shownWidths.get(id) ?? previous.tabWidths.get(id)
        if (width !== undefined) tabWidths.set(id, width)
      }
      const next: RowLayout = {
        availableWidth:
          areaWidth > 0
            ? areaWidth - pixelsOf(listStyle.paddingLeft) - pixelsOf(listStyle.paddingRight)
            : 0,
        gap: pixelsOf(listStyle.columnGap),
        moreButtonWidth: MORE_BUTTON_SIZE_IN_PIXELS + areaGap,
        tabWidths,
      }
      return isSameLayout(previous, next) ? previous : next
    })
  })
  // The row's width is the layout's, outside React: an observer follows it as the panel's edge or
  // its width menu move it.
  useEffect(() => {
    const area = areaRef.current
    if (!area) return
    const observer = new ResizeObserver(() => measure())
    observer.observe(area)
    return () => observer.disconnect()
  }, [])
  // The tabs' widths are the layout's too: measured after each commit, before the paint, so a tab
  // that opens or whose title changes takes its place at once. An unchanged measure renders
  // nothing again.
  useLayoutEffect(() => {
    measure()
  })

  const isMeasured = layout.availableWidth > 0 && tabIds.every((id) => layout.tabWidths.has(id))
  const visibleIds = isMeasured
    ? visibleTabIdsOf({
        tabs: tabIds.map((id) => ({ id, width: layout.tabWidths.get(id) ?? 0 })),
        activeTabId,
        availableWidth: layout.availableWidth,
        gap: layout.gap,
        moreButtonWidth: layout.moreButtonWidth,
      })
    : tabIds
  return { areaRef, visibleIds }
}
