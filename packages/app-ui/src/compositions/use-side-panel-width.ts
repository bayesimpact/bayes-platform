import { useResizableWidth, useStoredFlag } from "@bayes-platform/frontend-lib"
import { type RefObject, useEffect, useEffectEvent, useLayoutEffect, useState } from "react"

/** The narrowest and the widest the panel gets beside the page, by its edge or by a preset. */
const MIN_WIDTH_IN_PIXELS = 320
// Half of a wide window: the layout keeps the panel under two thirds of its row.
const MAX_WIDTH_IN_PIXELS = 1280

/** The share of its row the panel takes at most beside the page, as its `lg:max-w-2/3` holds it. */
const MAX_SHARE_OF_ROW = 2 / 3

/**
 * The widths the person picks in the panel's menu, narrowest first, as the menu lists them: a
 * third or half of the panel's row, the room the page and the panel share beside the app's
 * sidebar, or the whole window, over the page.
 */
export const WIDTH_PRESETS = ["third", "half", "full"] as const

export type WidthPreset = (typeof WIDTH_PRESETS)[number]

/**
 * The share each preset takes, which the menu names it by: 33% and 50% of the panel's row,
 * 100% of the window.
 */
export const PRESET_SHARES = {
  third: 1 / 3,
  half: 0.5,
  full: 1,
} satisfies Record<WidthPreset, number>

export type UseSidePanelWidthOptions = {
  /**
   * Where this device keeps the width the person gave, and whether they asked for the whole
   * window.
   */
  storageKey: string
  /** The panel, whose row the layout caps it in. */
  panelRef: RefObject<HTMLElement | null>
  /** Whether the panel docks beside the page, from a laptop's width. */
  isDocked: boolean
  /** Called with the width the panel is about to take beside the page. */
  onResize: (nextWidth: number) => void
  /**
   * The preset the panel opens at beside the page, whatever width it had last. The device does
   * not keep it: the width the person gave stays theirs for the next panels.
   */
  initialPreset?: WidthPreset
  /** Called when the person gives the panel a width, by its edge or its menu. */
  onWidthChosen?: () => void
}

/**
 * The width of the side panel: the one the person gave by its edge, or a preset of its menu.
 * It never goes past two thirds of the panel's row, which the layout shows at most, so the edge,
 * the arrow keys and the separator's value all move the width on screen.
 */
export function useSidePanelWidth({
  storageKey,
  panelRef,
  isDocked,
  onResize,
  initialPreset,
  onWidthChosen,
}: UseSidePanelWidthOptions) {
  // Whether the person asked for the whole window, which this device keeps for the next panels
  // until they pick another width.
  const [isFullScreenStored, storeFullScreen] = useStoredFlag(`${storageKey}.fullScreen`)
  // The preset the person picked, until they drag the edge or the row changes; the whole
  // window lasts. A panel beside the page opens at the preset the page asks, from its first
  // frame, so it never shows the full screen the person kept for a moment.
  const [preset, setPreset] = useState<WidthPreset | null>(() => {
    if (initialPreset && isDocked) return initialPreset
    return isFullScreenStored ? "full" : null
  })
  const pickPreset = (next: WidthPreset | null) => {
    setPreset(next)
    storeFullScreen(next === "full")
  }
  const [rowWidth, setRowWidth] = useState(0)
  // The row is outside React: an observer follows its width, which the window and the sidebar
  // change. A share of the row's former width is no longer the panel's; the full screen follows
  // the window.
  useEffect(() => {
    const row = panelRef.current?.parentElement
    if (!row) return
    let lastRowWidth = 0
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const nextRowWidth = entry.contentRect.width
      if (lastRowWidth > 0 && nextRowWidth !== lastRowWidth) {
        setPreset((current) => (current === "full" ? current : null))
      }
      lastRowWidth = nextRowWidth
      setRowWidth(nextRowWidth)
    })
    observer.observe(row)
    return () => observer.disconnect()
  }, [panelRef])
  // A row the layout does not measure, as the tests' is not, leaves the widest width.
  const maxWidth =
    rowWidth > 0
      ? Math.max(MIN_WIDTH_IN_PIXELS, Math.min(MAX_WIDTH_IN_PIXELS, rowWidth * MAX_SHARE_OF_ROW))
      : MAX_WIDTH_IN_PIXELS
  const resizable = useResizableWidth({
    storageKey,
    defaultWidth: 384,
    minWidth: MIN_WIDTH_IN_PIXELS,
    maxWidth: Math.floor(maxWidth),
    edge: "left",
    onResize: (nextWidth) => {
      // A width the person gave by the edge is no preset.
      pickPreset(null)
      onResize(nextWidth)
      onWidthChosen?.()
    },
  })
  const choosePreset = (next: WidthPreset) => {
    if (next === "full") {
      pickPreset(next)
      onWidthChosen?.()
      return
    }
    const asked = Math.round(rowWidthOf(panelRef.current) * PRESET_SHARES[next])
    resizable.resizeTo(asked)
    // After the resize, which forgets the preset the panel was on. A share the panel's limits
    // cut short is no preset: the menu then names the width the panel got.
    pickPreset(asked >= MIN_WIDTH_IN_PIXELS && asked <= maxWidth ? next : null)
  }
  const openAtInitialPreset = useEffectEvent(() => {
    // Below a laptop's width, the panel covers the page and has one width.
    if (!initialPreset || !isDocked) return
    if (initialPreset !== "full") {
      const asked = Math.round(rowWidthOf(panelRef.current) * PRESET_SHARES[initialPreset])
      onResize(Math.min(maxWidth, Math.max(MIN_WIDTH_IN_PIXELS, asked)))
      resizable.showWidth(asked)
      if (asked < MIN_WIDTH_IN_PIXELS || asked > maxWidth) {
        setPreset(null)
        return
      }
    }
    setPreset(initialPreset)
  })
  // The layout is outside React: the row's width gives the share the panel opens at, once it
  // shows, and before the first paint, so the panel never shows the width it had last.
  useLayoutEffect(() => openAtInitialPreset(), [])
  // The window is outside React: an effect subscribes to its resize, after which a share of
  // its former width is no longer the panel's. The full screen follows the window.
  useEffect(() => {
    const forgetShare = () => setPreset((current) => (current === "full" ? current : null))
    window.addEventListener("resize", forgetShare)
    return () => window.removeEventListener("resize", forgetShare)
  }, [])
  return {
    width: resizable.width,
    handleProps: resizable.handleProps,
    preset,
    isFullScreen: isDocked && preset === "full",
    choosePreset,
  }
}

/**
 * The width of the panel's row, the room the page and the panel share beside the app's sidebar.
 * A layout that measures nothing, as the tests' does, gives the window's.
 */
export const rowWidthOf = (panel: HTMLElement | null) =>
  panel?.parentElement?.getBoundingClientRect().width || window.innerWidth

/**
 * What a control of the panel's width needs: the preset the panel is on, `null` once the person
 * dragged its edge, the width the person asked, and how to pick a preset. The control measures
 * the panel itself, from its own element, when it opens (`shareOfRow`).
 */
export type SidePanelWidthControl = {
  value: WidthPreset | null
  /** The width the person asked, in pixels, for a layout that measures nothing. */
  width: number
  onChange: (preset: WidthPreset) => void
}

/**
 * The share of its row the panel shows, measured from an element inside it: the layout may show
 * the panel narrower than the width the person asked, which a layout that measures nothing, as
 * the tests' does, leaves as it is.
 */
export function shareOfRow(inside: HTMLElement | null, askedWidth: number): number {
  const panel = inside?.closest("aside") ?? null
  const width = panel?.getBoundingClientRect().width || askedWidth
  return Math.min(1, width / rowWidthOf(panel))
}

/** What a control holds while the panel has a width the person gave by its edge. */
export const CUSTOM_WIDTH = "custom"

/** The preset a value of a control names, if it names one. */
export const widthPresetOf = (value: unknown): WidthPreset | undefined =>
  WIDTH_PRESETS.find((preset) => preset === value)

/**
 * The width a control shows as chosen, with the share it reads as. A width the person gave by
 * the panel's edge is named by its share of its row; when that share reads as one of the
 * presets, 33% or 50%, the preset is chosen, so no two choices say the same. The whole window is
 * the full screen alone: a panel beside the page never reads as 100%.
 */
export function chosenWidthOf(
  value: WidthPreset | null,
  share: number,
  percent: Intl.NumberFormat,
): { chosen: WidthPreset | typeof CUSTOM_WIDTH; shareLabel: string } {
  const shareLabel = percent.format(share)
  const sameAsPreset = WIDTH_PRESETS.find(
    (preset) => preset !== "full" && percent.format(PRESET_SHARES[preset]) === shareLabel,
  )
  return { chosen: value ?? sameAsPreset ?? CUSTOM_WIDTH, shareLabel }
}
