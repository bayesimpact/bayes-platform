import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@bayes-platform/app-ui/components/trace"
import { Trans } from "@lingui/react/macro"
import { CircleAlertIcon } from "lucide-react"

export type McpAppNoticeProps = {
  /**
   * The origin that was to serve the card's sandbox, when its page is what did not load. The
   * notice then names its address, for the person to pass on.
   */
  sandboxOrigin?: string
}

/** The host of an origin, or the origin itself when it is not a URL. */
function hostOf(origin: string): string {
  try {
    return new URL(origin).host
  } catch {
    // Not a URL: shown as it is.
    return origin
  }
}

/** The line every notice shows: it says the card is missing, and guesses no cause. */
function NoticeLine() {
  return (
    <TraceLine>
      <TraceIcon>
        <CircleAlertIcon />
      </TraceIcon>
      <TraceTitle>
        <Trans>The interactive card could not be displayed.</Trans>
      </TraceTitle>
    </TraceLine>
  )
}

/**
 * What a reply shows in place of an MCP App card that could not render, under the tool's text,
 * with the shadcn Trace, as the reply's steps and sources. When the sandbox page is what did not
 * load, the line opens on the address it loads from, to give an IT team or the support.
 */
export function McpAppNotice({ sandboxOrigin }: McpAppNoticeProps) {
  if (sandboxOrigin === undefined) {
    return (
      <Trace>
        <NoticeLine />
      </Trace>
    )
  }
  const sandboxHost = hostOf(sandboxOrigin)
  return (
    <Trace>
      <TraceCollapsible>
        <TraceCollapsibleTrigger>
          <NoticeLine />
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <p className="text-sm text-muted-foreground">
            <Trans>
              The card loads from <code className="font-mono text-xs">{sandboxHost}</code>, an
              address your browser could not reach.
            </Trans>
          </p>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  )
}
