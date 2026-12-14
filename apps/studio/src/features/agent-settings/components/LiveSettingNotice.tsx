import { Trans } from "@lingui/react/macro"
import { ZapIcon } from "lucide-react"

/**
 * Marks a setting that is not part of the draft: the API keeps it on the agent itself, so a
 * change applies in production at once and no version holds it. In amber, as the Studio of
 * apps/web marks it.
 */
export function LiveSettingNotice() {
  return (
    <p className="flex items-center gap-1.5 text-sm text-amber-700 dark:text-amber-400">
      <ZapIcon aria-hidden className="size-3.5 shrink-0" />
      <span>
        <Trans>
          A change here applies at once <strong className="font-semibold">in production</strong>.
        </Trans>
      </span>
    </p>
  )
}
