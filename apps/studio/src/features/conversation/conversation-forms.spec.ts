import { describe, expect, it } from "vitest"
import { withSubSessionForms } from "./conversation-forms"

const SCHEMA = { properties: { title: { type: "string" } } }

const form = (agentId: string, state: Record<string, unknown> = {}) => ({
  agentId,
  agentName: "Helpful Assistant",
  status: "in_progress" as const,
  state,
  outputJsonSchema: SCHEMA,
  updatedAt: 10,
})

describe("withSubSessionForms", () => {
  const assistantId = crypto.randomUUID()
  const relayId = crypto.randomUUID()

  it("keeps the conversation's forms when it has no sub-session", () => {
    const forms = [form(assistantId)]
    expect(withSubSessionForms(forms, [])).toEqual(forms)
  })

  it("adds the form a relay sub-agent filled in its sub-session", () => {
    const filled = { ...form(relayId, { title: "Refund" }), status: "concluded" as const }
    const forms = withSubSessionForms(
      [form(assistantId)],
      [
        {
          agentId: relayId,
          agentName: "Ticket Writer",
          outputJsonSchema: SCHEMA,
          session: { forms: [filled] },
        },
      ],
    )
    expect(forms).toEqual([
      form(assistantId),
      {
        agentId: relayId,
        agentName: "Ticket Writer",
        status: "concluded",
        state: { title: "Refund" },
        outputJsonSchema: SCHEMA,
        updatedAt: 10,
      },
    ])
  })

  it("shows an empty form for a relay sub-agent that wrote nothing yet", () => {
    const [relayForm] = withSubSessionForms(
      [],
      [
        {
          agentId: relayId,
          agentName: "Ticket Writer",
          outputJsonSchema: SCHEMA,
          session: { forms: [] },
        },
      ],
    )
    expect(relayForm).toMatchObject({ agentId: relayId, status: "in_progress", state: {} })
  })

  it("leaves out a sub-agent that fills no form in", () => {
    expect(
      withSubSessionForms(
        [],
        [{ agentId: relayId, agentName: "Ticket Writer", session: { forms: [] } }],
      ),
    ).toEqual([])
  })

  it("takes the sub-session's form over one the conversation held for the same agent", () => {
    const forms = withSubSessionForms(
      [form(relayId, { title: "Old" })],
      [
        {
          agentId: relayId,
          agentName: "Ticket Writer",
          outputJsonSchema: SCHEMA,
          session: { forms: [form(relayId, { title: "New" })] },
        },
      ],
    )
    expect(forms).toHaveLength(1)
    expect(forms[0]?.state).toEqual({ title: "New" })
  })
})
