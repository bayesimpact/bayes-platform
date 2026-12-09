import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"
import type { ReactNode, RefObject } from "react"

export type ChoiceMenuProps<TValue extends string> = {
  /** What the choice sets, which names the button for screen readers with its current value. */
  label: string
  value: TValue
  options: { value: TValue; label: string }[]
  /** Classes of the button, such as its width. */
  className?: string
  /** Where the focus goes once the menu closes: its button, unless told otherwise. */
  finalFocus?: RefObject<HTMLElement | null>
  /** Items after the choices, below a separator, such as one that adds a choice. */
  footer?: ReactNode
  onChange: (value: TValue) => void
}

/** One choice among a few, as a button that names it and a menu of the others. */
export function ChoiceMenu<TValue extends string>({
  label,
  value,
  options,
  className,
  finalFocus,
  footer,
  onChange,
}: ChoiceMenuProps<TValue>) {
  const { t } = useLingui()
  const current: string = options.find((option) => option.value === value)?.label ?? value
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn("justify-between font-normal", className)}
            aria-label={t({
              message: `${label}: ${current}`,
              comment: "The name of a menu button for screen readers: what it sets, then its value",
            })}
          />
        }
      >
        <span className="truncate">{current}</span>
        <ChevronDownIcon aria-hidden className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        finalFocus={finalFocus}
        // As wide as its longest choice, and never narrower than the button: a short choice picked
        // would wrap the others.
        className="w-auto min-w-(--anchor-width)"
      >
        <DropdownMenuRadioGroup
          value={value}
          onValueChange={(next) => {
            const picked = options.find((option) => option.value === next)
            if (picked) onChange(picked.value)
          }}
        >
          {options.map((option) => (
            // The choice is made: the menu closes, as a select does.
            <DropdownMenuRadioItem key={option.value} value={option.value} closeOnClick>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {footer ? (
          <>
            <DropdownMenuSeparator />
            {footer}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
