import { ArrowRightIcon } from "lucide-react"
import type { ReactNode } from "react"

export type SettingsTabLinkProps = {
  onClick: () => void
  children: ReactNode
}

/** Opens another tab of the settings, from a setting that depends on one of that tab. */
export function SettingsTabLink({ onClick, children }: SettingsTabLinkProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex shrink-0 items-center gap-1 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground"
    >
      {children}
      <ArrowRightIcon aria-hidden className="size-3.5" />
    </button>
  )
}
