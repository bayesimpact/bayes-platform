import { Button } from "@bayes-platform/app-ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@bayes-platform/app-ui/components/dropdown-menu"
import { useLingui } from "@lingui/react/macro"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"
import type { RefObject } from "react"

export type ChoiceMenuProps<TValue extends string> = {
  /** What the choice sets, which names the button for screen readers with its current value. */
  label: string
  value: TValue
  options: { value: TValue; label: string }[]
  isDisabled?: boolean
  /** What the button reads while the value is none of the options. */
  placeholder?: string
  /** Classes of the button, such as its width. */
  className?: string
  /** Where the focus goes once the menu closes: its button, unless told otherwise. */
  finalFocus?: RefObject<HTMLElement | null>
  onChange: (value: TValue) => void
}

/** One choice among a few, as a button that names it and a menu of the others. */
export function ChoiceMenu<TValue extends string>({
  label,
  value,
  options,
  isDisabled = false,
  placeholder,
  className,
  finalFocus,
  onChange,
}: ChoiceMenuProps<TValue>) {
  const { t } = useLingui()
  const current: string =
    options.find((option) => option.value === value)?.label ?? placeholder ?? value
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
            disabled={isDisabled}
          />
        }
      >
        <span className="truncate">{current}</span>
        <ChevronDownIcon aria-hidden className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" finalFocus={finalFocus}>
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
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
