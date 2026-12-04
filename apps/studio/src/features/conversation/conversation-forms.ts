import {
  type AgentVersionOutputDto,
  type ConversationFormOutputDto,
  type ConversationSubSessionOutputDto,
  formSchemaOutputSchema,
} from "@bayes-platform/studio-contracts"

/** The schema of a form, as the chat reads it. */
type FormSchema = NonNullable<ConversationFormOutputDto["outputJsonSchema"]>

/**
 * The schema of the form the conversation's own agent fills in with its fillForm tool, as the
 * version its playground runs describes it: `null` when that version fills no form in, and
 * `undefined` while the version is not known (the versions load, or the person may not read
 * them).
 */
export function ownFormSchemaOf(
  version: AgentVersionOutputDto | null,
): FormSchema | null | undefined {
  if (!version) return undefined
  if (!version.fillFormEnabled) return null
  const schema = formSchemaOutputSchema.safeParse(version.outputJsonSchema)
  return schema.success ? schema.data : null
}

/** The conversation's own agent, with the schema of its form (`ownFormSchemaOf`). */
export type OwnForm = {
  agentId: string
  agentName: string
  schema: FormSchema | null | undefined
}

/**
 * The forms of a conversation with its own agent's, as the Studio of apps/web shows it: there
 * from the start, first, empty until the agent writes in it, on the schema of the version the
 * playground runs, whatever schema the conversation holds for it. A version that fills no form
 * in shows none for the agent. While the version is not known, the forms stay as they are.
 */
export function withOwnForm(
  forms: ConversationFormOutputDto[],
  own: OwnForm,
): ConversationFormOutputDto[] {
  if (own.schema === undefined) return forms
  const others = forms.filter((form) => form.agentId !== own.agentId)
  if (own.schema === null) return others
  const filled = forms.find((form) => form.agentId === own.agentId)
  return [
    {
      agentId: own.agentId,
      agentName: own.agentName,
      status: filled?.status ?? "in_progress",
      state: filled?.state ?? {},
      outputJsonSchema: own.schema,
      updatedAt: filled?.updatedAt ?? 0,
    },
    ...others,
  ]
}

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
