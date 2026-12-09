import { Button } from "@bayes-platform/app-ui/components/button"
import { SidePanelFrame } from "@bayes-platform/app-ui/compositions/SidePanelFrame"
import {
  SidePanelHostContext,
  type SidePanelHostState,
  type SidePanelTab,
} from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import type { WidthPreset } from "@bayes-platform/app-ui/compositions/use-side-panel-width"
import { useLingui } from "@lingui/react/macro"
import { XIcon } from "lucide-react"
import {
  type KeyboardEvent,
  type ReactNode,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
} from "react"
import { createPortal } from "react-dom"

export type SidePanelProps = {
  /**
   * What makes two panels the same thing, under a shell that gives a host: a panel the next page
   * renders with the same id keeps its tab, its place and its active state. Without one, a panel
   * is a tab of its own.
   */
  id?: string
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

type SidePanelHeaderProps = Pick<SidePanelProps, "title" | "description" | "onClose"> &
  Required<Pick<SidePanelProps, "takesFocus">> & {
    titleId: string
    widthMenu: ReactNode
    isCoveringPage: boolean
  }

/** The panel's header, which holds the title the focus lands on when the panel opens. */
function SidePanelHeader({
  title,
  description,
  onClose,
  takesFocus,
  titleId,
  widthMenu,
  isCoveringPage,
}: SidePanelHeaderProps) {
  const { t } = useLingui()
  const titleRef = useRef<HTMLHeadingElement>(null)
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

  return (
    <header className="flex items-start justify-between gap-2 px-4 pt-3 pb-2">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 ref={titleRef} id={titleId} tabIndex={-1} className="font-medium outline-none">
          {title}
        </h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {widthMenu}
        <Button variant="ghost" size="icon-sm" aria-label={t`Close the panel`} onClick={onClose}>
          <XIcon aria-hidden />
        </Button>
      </div>
    </header>
  )
}

type SidePanelAsTabProps = Omit<SidePanelProps, "id" | "takesFocus"> &
  Required<Pick<SidePanelProps, "id" | "takesFocus">> & {
    host: SidePanelHostState
  }

/**
 * A panel under a shell that gives a host: a tab of the host's panel, for as long as it is
 * mounted, whose body it renders into the tab through a portal. It stays in its page's tree,
 * which gives it its data, and its tab keeps what it holds while another is in front.
 */
function SidePanelAsTab({
  host,
  id,
  title,
  description,
  onClose,
  footer,
  takesFocus,
  initialPreset,
  onWidthChosen,
  children,
}: SidePanelAsTabProps) {
  const { register, update } = host
  // What the host calls when the person closes the tab or gives the panel a width.
  const callbacks = useRef({ onClose, onWidthChosen })
  // Syncs the callbacks the host calls with the page's latest, which may change at each render.
  useLayoutEffect(() => {
    callbacks.current = { onClose, onWidthChosen }
  })
  const tabOf = useEffectEvent(
    (): SidePanelTab => ({
      id,
      title,
      description,
      takesFocus,
      initialPreset,
      onClose: () => callbacks.current.onClose(),
      onWidthChosen: () => callbacks.current.onWidthChosen?.(),
    }),
  )
  // Syncs the host's tabs with this panel, before the first paint: its tab exists while the
  // panel is mounted.
  useLayoutEffect(() => register({ ...tabOf(), id }), [register, id])
  // Syncs the tab with what the page shows in it.
  useLayoutEffect(() => {
    update({ ...tabOf(), title, description, takesFocus, initialPreset })
  }, [update, title, description, takesFocus, initialPreset])

  // Escape from the body closes the tab: the body sits in the host's panel, but its keys go up
  // through the page's tree. A dialog or menu opened from it sits in a portal: its Escape closes
  // it alone.
  const handleKeyDown = (event: KeyboardEvent<HTMLFieldSetElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return
    event.preventDefault()
    onClose()
  }

  const body = host.bodyOf(id)
  if (!body) return null
  return createPortal(
    // The group of what the panel holds, which hears its keys before the page does: a fieldset,
    // the element of a group, as wide as the panel (`min-w-0`) rather than its widest line.
    <fieldset onKeyDown={handleKeyDown} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-sm">{children}</div>
      {footer ? <footer className="border-t px-4 py-3">{footer}</footer> : null}
    </fieldset>,
    body,
  )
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
 *
 * Under a shell that gives a host (`SidePanelHostContext`), it draws no panel of its own: it is a
 * tab of the host's panel, which shows its title as the tab's label.
 */
export function SidePanel({
  id,
  title,
  description,
  onClose,
  footer,
  takesFocus = true,
  initialPreset,
  onWidthChosen,
  children,
}: SidePanelProps) {
  const host = useContext(SidePanelHostContext)
  const titleId = useId()
  if (host) {
    return (
      <SidePanelAsTab
        host={host}
        id={id ?? titleId}
        title={title}
        description={description}
        onClose={onClose}
        footer={footer}
        takesFocus={takesFocus}
        initialPreset={initialPreset}
        onWidthChosen={onWidthChosen}
      >
        {children}
      </SidePanelAsTab>
    )
  }
  return (
    <SidePanelFrame
      labelledBy={titleId}
      onEscape={onClose}
      initialPreset={initialPreset}
      onWidthChosen={onWidthChosen}
      header={({ widthMenu, isCoveringPage }) => (
        <SidePanelHeader
          title={title}
          description={description}
          onClose={onClose}
          takesFocus={takesFocus}
          titleId={titleId}
          widthMenu={widthMenu}
          isCoveringPage={isCoveringPage}
        />
      )}
    >
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 text-sm">{children}</div>
      {footer ? <footer className="border-t px-4 py-3">{footer}</footer> : null}
    </SidePanelFrame>
  )
}
