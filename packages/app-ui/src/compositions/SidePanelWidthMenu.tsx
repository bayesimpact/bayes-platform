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
import {
  PRESET_SHARES,
  WIDTH_PRESETS,
  type WidthPreset,
} from "@bayes-platform/app-ui/compositions/use-side-panel-width"
import { Trans, useLingui } from "@lingui/react/macro"
import { PanelRightIcon } from "lucide-react"
import { useState } from "react"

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
export function SidePanelWidthMenu({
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
