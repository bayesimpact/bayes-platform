import { Button } from "@bayes-platform/app-ui/components/button"
import { SidePanelFrame } from "@bayes-platform/app-ui/compositions/SidePanelFrame"
import type { WidthPreset } from "@bayes-platform/app-ui/compositions/use-side-panel-width"
import { useLingui } from "@lingui/react/macro"
import { XIcon } from "lucide-react"
import { type ReactNode, useEffect, useId, useRef } from "react"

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
  const titleId = useId()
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
