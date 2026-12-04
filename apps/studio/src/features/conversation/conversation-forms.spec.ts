import { describe, expect, it } from "vitest"
import { buildAgentVersion } from "@/test/factories/agents.factory"
import { ownFormSchemaOf, withOwnForm, withSubSessionForms } from "./conversation-forms"

const SCHEMA = { properties: { title: { type: "string" } } }
const DRAFT_SCHEMA = { properties: { title: { type: "string" }, summary: { type: "string" } } }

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

describe("ownFormSchemaOf", () => {
  it("is the form of a version whose fillForm tool is on, as the chat reads it", () => {
    const version = buildAgentVersion({
      fillFormEnabled: true,
      outputJsonSchema: { type: "object", required: ["title"], ...DRAFT_SCHEMA },
    })
    expect(ownFormSchemaOf(version)).toEqual(DRAFT_SCHEMA)
  })

  it("is no form for a version whose fillForm tool is off, even with a schema", () => {
    expect(ownFormSchemaOf(buildAgentVersion({ outputJsonSchema: DRAFT_SCHEMA }))).toBeNull()
  })

  it("is no form for a version whose tool is on with nothing that makes a form", () => {
    expect(ownFormSchemaOf(buildAgentVersion({ fillFormEnabled: true }))).toBeNull()
    expect(
      ownFormSchemaOf(buildAgentVersion({ fillFormEnabled: true, outputJsonSchema: {} })),
    ).toBeNull()
  })

  it("is not known while the version is not", () => {
    expect(ownFormSchemaOf(null)).toBeUndefined()
  })
})

describe("withOwnForm", () => {
  const assistantId = crypto.randomUUID()
  const writerId = crypto.randomUUID()
  const own = { agentId: assistantId, agentName: "Helpful Assistant", schema: DRAFT_SCHEMA }

  it("shows the agent's form from the start, empty, before the agent wrote in it", () => {
    expect(withOwnForm([], own)).toEqual([
      {
        agentId: assistantId,
        agentName: "Helpful Assistant",
        status: "in_progress",
        state: {},
        outputJsonSchema: DRAFT_SCHEMA,
        updatedAt: 0,
      },
    ])
  })

  it("keeps what the agent noted, on the schema of the version the playground runs", () => {
    const filled = { ...form(assistantId, { title: "Refund" }), status: "concluded" as const }
    expect(withOwnForm([filled], own)).toEqual([
      {
        agentId: assistantId,
        agentName: "Helpful Assistant",
        status: "concluded",
        state: { title: "Refund" },
        outputJsonSchema: DRAFT_SCHEMA,
        updatedAt: 10,
      },
    ])
  })

  it("puts the agent's form first, before the form of a sub-agent that held the conversation", () => {
    const handedOver = form(writerId, { title: "Rewrite" })
    const forms = withOwnForm([handedOver, form(assistantId)], own)
    expect(forms.map((each) => each.agentId)).toEqual([assistantId, writerId])
    expect(forms[1]).toEqual(handedOver)
  })

  it("shows no form for the agent on a version that fills none in", () => {
    const handedOver = form(writerId)
    expect(withOwnForm([form(assistantId), handedOver], { ...own, schema: null })).toEqual([
      handedOver,
    ])
  })

  it("keeps the forms as the conversation holds them while the version is not known", () => {
    const forms = [form(assistantId)]
    expect(withOwnForm(forms, { ...own, schema: undefined })).toEqual(forms)
  })
})
