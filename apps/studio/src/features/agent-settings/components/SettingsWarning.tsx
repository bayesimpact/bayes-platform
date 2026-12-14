import { TriangleAlertIcon } from "lucide-react"
import type { ReactNode } from "react"

export type SettingsWarningProps = {
  children: ReactNode
}

/** What a setting exposes the agent to, in amber, beside the setting that does it. */
export function SettingsWarning({ children }: SettingsWarningProps) {
  return (
    <p
      role="note"
      className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
    >
      <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  )
}
