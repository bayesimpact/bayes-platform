import { Trans } from "@lingui/react/macro"
import { ZapIcon } from "lucide-react"

/**
 * Marks a setting that is not part of the draft: the API keeps it on the agent itself, so a
 * change applies in production at once and no version holds it.
 */
export function LiveSettingNotice() {
  return (
    <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
      <ZapIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      <span>
        <Trans>
          A change here applies at once{" "}
          <strong className="font-semibold text-foreground">in production</strong>.
        </Trans>
      </span>
    </p>
  )
}
