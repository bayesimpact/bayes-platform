import type {
  ConversationFormOutputDto,
  ConversationSubSessionOutputDto,
} from "@bayes-platform/studio-contracts"

/**
 * The forms of a conversation with those its relay sub-agents fill in, each in a sub-session of
 * its own, as the Studio of apps/web gathers them. A relay sub-agent's form shows as soon as the
 * sub-agent has a form to fill, empty until it writes in it, and takes the place of a form the
 * conversation already held for that agent.
 */
export function withSubSessionForms(
  forms: ConversationFormOutputDto[],
  subSessions: ConversationSubSessionOutputDto[],
): ConversationFormOutputDto[] {
  const relayForms = subSessions.flatMap((subSession): ConversationFormOutputDto[] => {
    if (!subSession.outputJsonSchema) return []
    const filled = subSession.session.forms.find((form) => form.agentId === subSession.agentId)
    return [
      {
        agentId: subSession.agentId,
        agentName: subSession.agentName,
        status: filled?.status ?? "in_progress",
        state: filled?.state ?? {},
        outputJsonSchema: subSession.outputJsonSchema,
        updatedAt: filled?.updatedAt ?? 0,
      },
    ]
  })
  const relayAgentIds = new Set(relayForms.map((form) => form.agentId))
  return [...forms.filter((form) => !relayAgentIds.has(form.agentId)), ...relayForms]
}
