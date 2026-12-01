import { Badge } from "@bayes-platform/app-ui/components/badge"
import { Trans } from "@lingui/react/macro"
import { BotIcon } from "lucide-react"

export type SubAgentReplyProps = {
  /** The name of the sub-agent, or `null` for an agent that is gone or that the person cannot read. */
  agentName: string | null
}

/**
 * The sub-agent that wrote a reply itself, under the reply, in the place of the version: the
 * revision of such a reply is the sub-agent's own, not one of this agent's versions.
 */
export function SubAgentReply({ agentName }: SubAgentReplyProps) {
  return (
    <p className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
      <Badge variant="secondary">
        <BotIcon aria-hidden />
        {agentName ?? <Trans>Missing agent</Trans>}
      </Badge>
    </p>
  )
}
