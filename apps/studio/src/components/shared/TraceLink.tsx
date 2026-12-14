import { ExternalLink } from "@bayes-platform/app-ui/compositions/ExternalLink"
import { Trans } from "@lingui/react/macro"
import { useEffect, useState } from "react"

export type TraceLinkProps = {
  /** Where the trace reads: `undefined` for who may not read traces, or for a session without one. */
  traceUrl: string | undefined
}

/**
 * The link to the technical trace of a session, as the Studio of apps/web keeps it: out of the
 * way until the Control key asks for it, and again to put it away. It shows nothing to a person
 * who may not read traces.
 */
export function TraceLink({ traceUrl }: TraceLinkProps) {
  const [isShown, setIsShown] = useState(false)
  const hasTrace = traceUrl !== undefined

  // The Control key shows and hides the link: a key of the window, which an effect subscribes to.
  useEffect(() => {
    if (!hasTrace) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Control") setIsShown((wasShown) => !wasShown)
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [hasTrace])

  if (!traceUrl || !isShown) return null
  return (
    <ExternalLink href={traceUrl} className="inline-flex items-center gap-1 text-sm">
      <Trans comment="The link to the technical trace of a session">Trace</Trans>
    </ExternalLink>
  )
}
