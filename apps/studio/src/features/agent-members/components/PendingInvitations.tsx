import { RELATIVE_TIME_INTERVAL_IN_MILLISECONDS, useNow } from "@bayes-platform/frontend-lib"
import type { AgentParamsDto } from "@bayes-platform/studio-contracts"
import { Trans } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { useId } from "react"
import { agentInvitationsQueryOptions } from "../api/queries"
import { PendingInvitationCard } from "./PendingInvitationCard"

export type PendingInvitationsProps = {
  agent: AgentParamsDto
  agentName: string
}

/**
 * The pending invitations that give an agent, under its members: those to the agent, and those
 * to its project that list it. Nothing shows while nobody waits.
 */
export function PendingInvitations({ agent, agentName }: PendingInvitationsProps) {
  const id = useId()
  const now = useNow(RELATIVE_TIME_INTERVAL_IN_MILLISECONDS, true)
  const { data: invitations } = useSuspenseQuery(agentInvitationsQueryOptions(agent))
  if (invitations.length === 0) return null
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-xl border bg-muted/35 p-4">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-lg font-medium">
          <Trans>Pending invitations</Trans>
        </h2>
        <p className="text-sm text-muted-foreground">
          <Trans>People invited to this agent who have not answered yet.</Trans>
        </p>
        <p className="text-sm text-muted-foreground">
          <Trans>
            Send each person their invitation link. They must sign in, or sign up, with the exact
            email address shown on their invitation, otherwise they will not see it.
          </Trans>
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {invitations.map((invitation) => (
          <PendingInvitationCard
            key={invitation.id}
            agent={agent}
            agentName={agentName}
            invitation={invitation}
            now={now}
          />
        ))}
      </ul>
    </section>
  )
}
