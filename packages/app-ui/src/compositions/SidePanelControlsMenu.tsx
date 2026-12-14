import { Button } from "@bayes-platform/app-ui/components/button"
import { Popover, PopoverContent, PopoverTrigger } from "@bayes-platform/app-ui/components/popover"
import { Separator } from "@bayes-platform/app-ui/components/separator"
import { ToggleGroup, ToggleGroupItem } from "@bayes-platform/app-ui/components/toggle-group"
import { ariaKeyShortcutsOf, ShortcutKeys } from "@bayes-platform/app-ui/compositions/ShortcutKeys"
import { SIDE_PANEL_MENU_HOVER_DELAY } from "@bayes-platform/app-ui/compositions/side-panel-host-context"
import {
  CUSTOM_WIDTH,
  chosenWidthOf,
  PRESET_SHARES,
  type SidePanelWidthControl,
  shareOfRow,
  WIDTH_PRESETS,
  widthPresetOf,
} from "@bayes-platform/app-ui/compositions/use-side-panel-width"
import { useLingui } from "@lingui/react/macro"
import { PanelRightIcon, XIcon } from "lucide-react"
import { useId, useRef, useState } from "react"

export type SidePanelControlsMenuProps = {
  /** The panel's width and how to change it. */
  width: SidePanelWidthControl
  /** Closes the panel, every tab with it. */
  onClose: () => void
  /** The letter that opens and closes the panel with the system's command key, if any. */
  shortcutKey?: string
}

/**
 * Whether a pointer event is one a screen reader or another assistive tool makes up, which only
 * looks like a mouse or a finger: the rule of Base UI's own `isVirtualPointerEvent`, which it
 * does not export.
 */
function isVirtualPointerEvent(event: PointerEvent) {
  const hasNoPressure = event.pressure === 0 && event.detail === 0
  return (
    (event.width === 0 && event.height === 0) ||
    // Chrome makes a screen reader's press a 1×1 mouse press with no pressure.
    (event.pointerType === "mouse" && event.width === 1 && event.height === 1 && hasNoPressure) ||
    // iOS VoiceOver's touch is less than a pixel wide.
    (event.pointerType === "touch" && event.width < 1 && event.height < 1 && hasNoPressure)
  )
}

/**
 * The one button at the end of the side panel's row, as in Claude Desktop: a click of the mouse
 * closes the panel, and the mouse that rests on it opens a popover with the panel's widths on
 * its first line, each named by its share of the panel's row, then the line that closes the
 * panel, with the keys of its shortcut. Any other press, of a finger, a pen, the keyboard or a
 * screen reader, opens the popover: a finger cannot rest on the button, and the button's name
 * says it holds the panel's options. A width the person gave by the panel's edge shows first, as
 * its own share, unless it reads as a preset (`chosenWidthOf`).
 */
export function SidePanelControlsMenu({ width, onClose, shortcutKey }: SidePanelControlsMenuProps) {
  const { t, i18n } = useLingui()
  const widthLabelId = useId()
  // Measured when the popover opens, with the row: the share it names is the one on screen then.
  const [share, setShare] = useState(0)
  // A share reads the same in every language, with the language's own spacing.
  const percent = new Intl.NumberFormat(i18n.locale, { style: "percent" })
  const { chosen, shareLabel } = chosenWidthOf(width.value, share, percent)
  // The button sits inside the panel, which it measures from.
  const triggerRef = useRef<HTMLButtonElement>(null)
  // Whether the press that ends in the next click is a real mouse's, read and cleared by it.
  const isMousePressRef = useRef(false)
  return (
    <Popover
      onOpenChange={(isOpen) => {
        if (isOpen) setShare(shareOfRow(triggerRef.current, width.width))
      }}
    >
      <PopoverTrigger
        openOnHover
        delay={SIDE_PANEL_MENU_HOVER_DELAY}
        onPointerDown={(event) => {
          isMousePressRef.current =
            event.pointerType === "mouse" && !isVirtualPointerEvent(event.nativeEvent)
        }}
        onClick={(event) => {
          const isMousePress = isMousePressRef.current
          isMousePressRef.current = false
          // A click of the mouse closes the panel, as in Claude Desktop. Any other, a finger's,
          // the keyboard's (whose `detail` is 0) or a screen reader's, opens the popover, which
          // it has no other way to reach.
          if (!isMousePress || event.detail === 0) return
          event.preventBaseUIHandler()
          onClose()
        }}
        render={
          <Button
            ref={triggerRef}
            variant="ghost"
            size="icon-sm"
            aria-label={t({
              message: "Panel options",
              comment: "The button at the end of the side panel's row: its width, and its closing",
            })}
          />
        }
      >
        <PanelRightIcon aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto min-w-56 gap-1 p-1">
        <div className="flex flex-col gap-1.5 px-1.5 py-1">
          <span id={widthLabelId} className="text-xs text-muted-foreground">
            {t`Panel width`}
          </span>
          <ToggleGroup
            aria-labelledby={widthLabelId}
            variant="outline"
            size="sm"
            spacing={1}
            value={[chosen]}
            onValueChange={(values) => {
              const preset = widthPresetOf(values[0])
              if (preset) width.onChange(preset)
            }}
          >
            {chosen === CUSTOM_WIDTH ? (
              <ToggleGroupItem
                value={CUSTOM_WIDTH}
                aria-label={t({
                  message: `${shareLabel}, custom`,
                  comment:
                    "A width of the side panel the person set by hand, beside the preset widths",
                })}
              >
                {shareLabel}
              </ToggleGroupItem>
            ) : null}
            {WIDTH_PRESETS.map((preset) => (
              <ToggleGroupItem key={preset} value={preset}>
                {percent.format(PRESET_SHARES[preset])}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <Separator />
        <Button
          variant="ghost"
          className="justify-start gap-2 px-1.5"
          aria-keyshortcuts={shortcutKey ? ariaKeyShortcutsOf(shortcutKey) : undefined}
          onClick={onClose}
        >
          <XIcon aria-hidden />
          <span className="flex-1 text-left">{t`Close the panel`}</span>
          {shortcutKey ? (
            <span aria-hidden>
              <ShortcutKeys letter={shortcutKey} />
            </span>
          ) : null}
        </Button>
      </PopoverContent>
    </Popover>
  )
}
