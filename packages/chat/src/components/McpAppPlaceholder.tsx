import { Trans } from "@lingui/react/macro"
import { DotGridLoader } from "./DotGridLoader"

/** What an app's card shows while its HTML or the app itself loads: the Bayes Impact loader. */
export function McpAppPlaceholder() {
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="absolute inset-0 flex min-h-18 items-center gap-2 rounded-xl border bg-background px-4 text-sm text-muted-foreground"
    >
      <DotGridLoader />
      <span className="shimmer motion-reduce:shimmer-none">
        <Trans>Loading the interactive card…</Trans>
      </span>
    </div>
  )
}
