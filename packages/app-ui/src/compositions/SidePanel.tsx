import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { useSidebar } from "@bayes-platform/app-ui/components/sidebar"
import { ResizeHandle } from "@bayes-platform/app-ui/compositions/ResizeHandle"
import { SidePanelStorageKeyContext } from "@bayes-platform/app-ui/compositions/side-panel-storage-key-context"
import { SidebarFoldContext } from "@bayes-platform/app-ui/compositions/sidebar-fold-context"
import {
  useInertPageBehind,
  useMediaQuery,
  useResizableWidth,
  useStoredFlag,
} from "@bayes-platform/frontend-lib"
import { Trans, useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { PanelRightIcon, XIcon } from "lucide-react"
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react"

/** Under this width, the page beside a panel is too narrow to read: the sidebar gives way. */
const MIN_PAGE_WIDTH_IN_PIXELS = 480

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
const WIDTH_PRESETS = ["third", "half", "full"] as const

type WidthPreset = (typeof WIDTH_PRESETS)[number]

/**
 * The share each preset takes, which the menu names it by: 33% and 50% of the panel's row,
 * 100% of the window.
 */
const PRESET_SHARES = {
  third: 1 / 3,
  half: 0.5,
  full: 1,
} satisfies Record<WidthPreset, number>

type UseSidePanelWidthOptions = {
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
function useSidePanelWidth({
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
const rowWidthOf = (panel: HTMLElement | null) =>
  panel?.parentElement?.getBoundingClientRect().width || window.innerWidth

/** The preset a value of the menu names, if it names one. */
const widthPresetOf = (value: unknown): WidthPreset | undefined =>
  WIDTH_PRESETS.find((preset) => preset === value)

/** What the menu's choice holds while the panel has a width the person gave by its edge. */
const CUSTOM_WIDTH = "custom"

type WidthChoicesProps = {
  /** The preset the panel is on; `null` once the person dragged its edge. */
  value: WidthPreset | null
  onChange: (preset: WidthPreset) => void
  /** The share of its row the panel took when the menu opened. */
  share: number
  percent: Intl.NumberFormat
}

/**
 * The widths the menu offers, with the panel's own ticked. A width the person gave by the
 * panel's edge is named by its share of its row; when that share reads as one of the presets,
 * 33% or 50%, the preset is ticked and no other line says the same. The whole window is the full
 * screen alone: a panel beside the page never reads as 100%.
 */
function WidthChoices({ value, share, percent, onChange }: WidthChoicesProps) {
  const shareLabel = percent.format(share)
  // The preset the panel's width reads as, though the person did not pick it.
  const sameAsPreset = WIDTH_PRESETS.find(
    (preset) => preset !== "full" && percent.format(PRESET_SHARES[preset]) === shareLabel,
  )
  const chosen = value ?? sameAsPreset ?? CUSTOM_WIDTH
  return (
    <DropdownMenuRadioGroup
      value={chosen}
      onValueChange={(next) => {
        const preset = widthPresetOf(next)
        if (preset) onChange(preset)
      }}
    >
      {chosen === CUSTOM_WIDTH ? (
        <DropdownMenuRadioItem value={CUSTOM_WIDTH} closeOnClick>
          {shareLabel}
          <span className="text-muted-foreground">
            <Trans comment="A width of the side panel the person set by hand, beside the preset widths">
              Custom
            </Trans>
          </span>
        </DropdownMenuRadioItem>
      ) : null}
      {WIDTH_PRESETS.map((preset) => (
        <DropdownMenuRadioItem key={preset} value={preset} closeOnClick>
          {percent.format(PRESET_SHARES[preset])}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  )
}

type SidePanelWidthMenuProps = {
  /** The preset the panel is on; `null` once the person dragged its edge. */
  value: WidthPreset | null
  /**
   * The width the panel shows, in pixels, which the menu names as a share while it is no preset:
   * the layout may show the panel narrower than the width the person asked.
   */
  measureWidth: () => number
  /** The width of the panel's row, in pixels, which the share is of. */
  measureRow: () => number
  onChange: (preset: WidthPreset) => void
}

/**
 * The menu beside the panel's close button, which gives the panel one of its preset widths,
 * each named by its share of the panel's row. The whole window is the full screen. A width the
 * person gave by the panel's edge shows first, as its own share, unless it reads as a preset:
 * the menu always says how wide the panel is, once.
 */
function SidePanelWidthMenu({
  value,
  measureWidth,
  measureRow,
  onChange,
}: SidePanelWidthMenuProps) {
  const { t, i18n } = useLingui()
  // Measured when the menu opens, with the row: the share it names is the one on screen then.
  const [share, setShare] = useState(0)
  // A share reads the same in every language, with the language's own spacing.
  const percent = new Intl.NumberFormat(i18n.locale, { style: "percent" })
  return (
    <DropdownMenu
      onOpenChange={(isOpen) => {
        if (isOpen) setShare(Math.min(1, measureWidth() / measureRow()))
      }}
    >
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={t`Panel width`} />}
      >
        <PanelRightIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <Trans>Panel width</Trans>
          </DropdownMenuLabel>
          <WidthChoices value={value} share={share} percent={percent} onChange={onChange} />
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export type SidePanelProps = {
  title: ReactNode
  description?: ReactNode
  onClose: () => void
  /** What the panel ends with, such as an action on everything it lists. */
  footer?: ReactNode
  /**
   * Whether the panel takes the focus when it shows, as one the person just opened does. A panel
   * the page shows from the start leaves the focus where it is, unless it covers the page.
   */
  takesFocus?: boolean
  /**
   * The width the panel opens at beside the page, a preset of its menu, in place of the width
   * the person gave it last, as a panel the page opens by itself may ask.
   */
  initialPreset?: WidthPreset
  /**
   * Called when the person gives the panel a width, by its edge or its menu: a page that opens
   * the panel at a preset may then leave the next pages theirs.
   */
  onWidthChosen?: () => void
  children: ReactNode
}

/**
 * A panel docked on the right of the page, beside it rather than over it, as an artifact opens in
 * the Claude app: a card with rounded corners and a soft shadow, a little apart from the window's
 * edge, while the page stays in view and usable. Below a laptop's width, which leaves too
 * little room for both, it covers the page, which turns inert behind it as behind a dialog.
 *
 * Opening it moves the focus to its title, so the keyboard and screen readers land in it; Escape
 * closes it from anywhere inside, and the focus goes back to what opened it. The person resizes
 * it by its left edge, or picks a width in the menu beside its close button: a third or half
 * of the room it shares with the page beside the app's sidebar, or the whole window, where it
 * covers the page as it does on a phone. This device keeps that width for the next panels.
 * Opened or stretched so wide that the page has little room left, it folds the sidebar, for the
 * visit alone when the app's shell gives `SidebarFoldContext`.
 */
export function SidePanel({
  title,
  description,
  onClose,
  footer,
  takesFocus = true,
  initialPreset,
  onWidthChosen,
  children,
}: SidePanelProps) {
  const { t } = useLingui()
  // Each app's shell names the key, so the width a person saved stays theirs.
  const storageKey = useContext(SidePanelStorageKeyContext)
  const titleId = useId()
  const titleRef = useRef<HTMLHeadingElement>(null)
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
  // What had the focus before the panel opened, kept across a re-run of the effect.
  const openerRef = useRef<Element | null>(null)
  // The focus is outside React, which an effect moves when the panel opens and closes.
  useEffect(() => {
    if (openerRef.current === null) openerRef.current = document.activeElement
    const opener = openerRef.current
    // A panel over an inert page takes the focus, or the keyboard is left behind it.
    if (takesFocus || isCoveringPage) titleRef.current?.focus()
    return () => {
      // A panel closed with the focus in it leaves the focus nowhere: it goes back to the opener.
      const isFocusLost =
        document.activeElement === null || document.activeElement === document.body
      if (isFocusLost && opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [takesFocus, isCoveringPage])

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // A dialog or menu opened from the panel sits in a portal: its Escape closes it alone.
    if (event.key !== "Escape" || event.defaultPrevented) return
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return
    event.preventDefault()
    onClose()
  }

  return (
    <aside
      ref={panelRef}
      onKeyDown={handleKeyDown}
      aria-labelledby={titleId}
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
      <header className="flex items-start justify-between gap-2 px-4 pt-3 pb-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 ref={titleRef} id={titleId} tabIndex={-1} className="font-medium outline-none">
            {title}
          </h2>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {/* Below a laptop's width the panel covers the page already: it has one width. */}
          {isDocked ? (
            <SidePanelWidthMenu
              value={panelWidth.preset}
              // A layout that measures nothing, as the tests' does, leaves the width asked.
              measureWidth={() =>
                panelRef.current?.getBoundingClientRect().width || panelWidth.width
              }
              measureRow={() => rowWidthOf(panelRef.current)}
              onChange={panelWidth.choosePreset}
            />
          ) : null}
          <Button variant="ghost" size="icon-sm" aria-label={t`Close the panel`} onClick={onClose}>
            <XIcon aria-hidden />
          </Button>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 text-sm">{children}</div>
      {footer ? <footer className="border-t px-4 py-3">{footer}</footer> : null}
    </aside>
  )
}
