import { useSidebar } from "@bayes-platform/app-ui/components/sidebar"
import { ResizeHandle } from "@bayes-platform/app-ui/compositions/ResizeHandle"
import { SidePanelWidthMenu } from "@bayes-platform/app-ui/compositions/SidePanelWidthMenu"
import { SidePanelStorageKeyContext } from "@bayes-platform/app-ui/compositions/side-panel-storage-key-context"
import { SidebarFoldContext } from "@bayes-platform/app-ui/compositions/sidebar-fold-context"
import {
  rowWidthOf,
  type SidePanelWidthControl,
  useSidePanelWidth,
  type WidthPreset,
} from "@bayes-platform/app-ui/compositions/use-side-panel-width"
import { useInertPageBehind, useMediaQuery } from "@bayes-platform/frontend-lib"
import { useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
} from "react"

/** Under this width, the page beside a panel is too narrow to read: the sidebar gives way. */
const MIN_PAGE_WIDTH_IN_PIXELS = 480

export type SidePanelFrameProps = {
  /** The id of the element that names the panel. */
  labelledBy: string
  /** Called when Escape is pressed from anywhere inside the panel. */
  onEscape: () => void
  /**
   * The width the panel opens at beside the page, a preset of its menu, in place of the width
   * the person gave it last.
   */
  initialPreset?: WidthPreset
  /** Called when the person gives the panel a width, by its edge or its menu. */
  onWidthChosen?: () => void
  /**
   * The panel's header, which places the width menu where the caller wants it, or builds its own
   * control on `widthControl`. Both are `null` below a laptop's width, where the panel covers the
   * page and has one width. `isCoveringPage` says whether the panel covers the page, below a
   * laptop's width or over the whole window.
   */
  header: (controls: {
    widthMenu: ReactNode
    widthControl: SidePanelWidthControl | null
    isCoveringPage: boolean
  }) => ReactNode
  children: ReactNode
  /** The panel's element, for the focus rules of the caller. */
  ref?: Ref<HTMLElement>
}

/**
 * The frame of a panel docked on the right of the page, beside it rather than over it: a card
 * with rounded corners and a soft shadow, a little apart from the window's edge, while the page
 * stays in view and usable. It owns the panel's width (the resize handle and the menu), its full
 * screen, the folding of the sidebar when the page has too little room left, the inert page
 * behind a panel that covers it, and Escape. Below a laptop's width, which leaves too little
 * room for both, it covers the page.
 */
export function SidePanelFrame({
  labelledBy,
  onEscape,
  initialPreset,
  onWidthChosen,
  header,
  children,
  ref,
}: SidePanelFrameProps) {
  const { t } = useLingui()
  // Each app's shell names the key, so the width a person saved stays theirs.
  const storageKey = useContext(SidePanelStorageKeyContext)
  const panelRef = useRef<HTMLElement>(null)
  // Tailwind's `lg`, from which the panel docks beside the page.
  const isDocked = useMediaQuery("(min-width: 64rem)")
  const sidebar = useSidebar()
  const foldSidebar = useContext(SidebarFoldContext)
  // A panel that leaves the page beside it little room folds the sidebar, which gives the page
  // its width back. The person opens the sidebar again when they want it.
  const makeRoomForPage = (nextPanelWidth?: number) => {
    const panel = panelRef.current
    const page = panel?.previousElementSibling
    if (!panel || !isDocked || !sidebar.open || !(page instanceof HTMLElement)) return
    // The page loses what the panel is about to gain, before the layout shows it.
    const panelGrowth =
      nextPanelWidth === undefined ? 0 : nextPanelWidth - panel.getBoundingClientRect().width
    if (page.clientWidth - panelGrowth >= MIN_PAGE_WIDTH_IN_PIXELS) return
    // The app's shell folds it for the visit alone, when it says how.
    if (foldSidebar) foldSidebar()
    else sidebar.setOpen(false)
  }
  const makeRoomOnOpen = useEffectEvent(() => makeRoomForPage())
  // The layout is outside React: the page is measured once the panel shows beside it, as a panel
  // opens at the width the person gave it last, which may be a wide one.
  useEffect(() => {
    if (isDocked) makeRoomOnOpen()
  }, [isDocked])
  const panelWidth = useSidePanelWidth({
    storageKey,
    panelRef,
    isDocked,
    // Stretched, the panel may leave the page too little room too.
    onResize: makeRoomForPage,
    initialPreset,
    onWidthChosen,
  })
  const { isFullScreen } = panelWidth
  // Below a laptop's width or over the whole window, the panel covers the page.
  const isCoveringPage = !isDocked || isFullScreen
  useInertPageBehind(panelRef, isCoveringPage, '[data-slot="sidebar-wrapper"]')
  // Below a laptop's width the panel covers the page already: it has one width.
  const widthControl: SidePanelWidthControl | null = isDocked
    ? { value: panelWidth.preset, width: panelWidth.width, onChange: panelWidth.choosePreset }
    : null

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // A dialog or menu opened from the panel sits in a portal: its Escape closes it alone.
    if (event.key !== "Escape" || event.defaultPrevented) return
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return
    event.preventDefault()
    onEscape()
  }

  // The panel's own ref feeds the width and the inert page; the caller's gets the element too.
  const setPanel = (element: HTMLElement | null) => {
    panelRef.current = element
    // A cleanup the caller's ref returns stays its own: React then calls this function with
    // `null` as the panel leaves, which empties the panel's own ref too.
    if (typeof ref === "function") ref(element)
    else if (ref) ref.current = element
  }

  return (
    <aside
      ref={setPanel}
      onKeyDown={handleKeyDown}
      aria-labelledby={labelledBy}
      // Safe: a custom property, which `CSSProperties` knows only where an app declares it, as the
      // sidebar's own does.
      style={{ "--side-panel-width": `${panelWidth.width}px` } as CSSProperties}
      className={cn(
        "fixed inset-0 z-30 flex flex-col bg-background duration-200 animate-in fade-in-0 slide-in-from-right-4",
        // Beside the page from a laptop's width, unless the person asked for the whole window.
        !isFullScreen &&
          "lg:relative lg:inset-auto lg:z-20 lg:my-2 lg:mr-2 lg:w-(--side-panel-width) lg:max-w-2/3 lg:shrink-0 lg:rounded-xl lg:border lg:border-foreground/15 lg:shadow-sm",
      )}
    >
      {/* Over the whole window, the panel has no edge to drag. */}
      {isFullScreen ? null : (
        <ResizeHandle
          edge="left"
          aria-label={t`Resize the panel`}
          className="hidden lg:flex"
          {...panelWidth.handleProps}
        />
      )}
      {header({
        isCoveringPage,
        widthControl,
        widthMenu: isDocked ? (
          <SidePanelWidthMenu
            value={panelWidth.preset}
            // A layout that measures nothing, as the tests' does, leaves the width asked.
            measureWidth={() => panelRef.current?.getBoundingClientRect().width || panelWidth.width}
            measureRow={() => rowWidthOf(panelRef.current)}
            onChange={panelWidth.choosePreset}
          />
        ) : null,
      })}
      {children}
    </aside>
  )
}
