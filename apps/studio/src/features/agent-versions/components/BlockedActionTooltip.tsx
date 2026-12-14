import { Tooltip, TooltipContent, TooltipTrigger } from "@bayes-platform/app-ui/components/tooltip"
import type { ReactNode } from "react"

export type BlockedActionTooltipProps = {
  /** Why the action is off; `null` shows the button alone. */
  reason: ReactNode | null
  children: ReactNode
}

/**
 * Says why a button is off, when the person rests on it. A button that is off answers no
 * pointer, so the reason hangs on a wrapper around it.
 */
export function BlockedActionTooltip({ reason, children }: BlockedActionTooltipProps) {
  if (reason === null) return children
  return (
    <Tooltip>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the wrapper is what the keyboard reaches, since the button inside is off. */}
      <TooltipTrigger render={<span className="inline-flex" tabIndex={0} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  )
}
