import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import { useLingui } from "@lingui/react/macro"
import { XIcon } from "lucide-react"

export type RemovableBadgeProps = {
  name: string
  /** What the item is for, shown when the pointer rests on the badge. */
  description?: string
  isDisabled: boolean
  onRemove: () => void
}

/** An item attached to a setting, as a badge with the button that takes it away. */
export function RemovableBadge({ name, description, isDisabled, onRemove }: RemovableBadgeProps) {
  const { t } = useLingui()
  const badge = (
    <Badge variant="secondary">
      {name}
      <button
        type="button"
        disabled={isDisabled}
        aria-label={t`Remove ${name}`}
        className="opacity-60 hover:opacity-100 disabled:pointer-events-none"
        onClick={onRemove}
      >
        <XIcon aria-hidden className="size-3" />
      </button>
    </Badge>
  )
  if (!description) return badge
  return (
    <Tooltip>
      <TooltipTrigger render={<span />}>{badge}</TooltipTrigger>
      <TooltipContent className="max-w-xs text-balance">{description}</TooltipContent>
    </Tooltip>
  )
}
