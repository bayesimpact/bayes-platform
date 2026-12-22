import { DocumentsRagMode } from "@bayes-platform/api-contracts"
import { z } from "zod"
import type { AdditionalMetadata, LLMChatMessage } from "@/common/interfaces/llm-provider.interface"
import { defineTool, messageText, type Tool } from "@/external/llm/harness"
import { buildSubAgentTools } from "./sub-agent-tools"
import type { ToolExecutionLog } from "./tools/tool-execution-log"

/** The tool of the given name, run as the turn would run it. */
function toolNamed(tools: Tool[], name: string): Tool {
  const found = tools.find((tool) => tool.name === name)
  if (!found) throw new Error(`No tool named ${name}`)
  return found
}

const callContext = { callId: "call-1" }

describe("buildSubAgentTools", () => {
  it("runs the sub-agent with its own model options", async () => {
    const childAgent = {
      id: "child-agent-id",
      projectId: "project-id",
      organizationId: "organization-id",
      name: "Helpful Assistant",
      type: "conversation",
    }
    const childAgentSettings = {
      id: "child-agent-id-settings",
      projectId: "project-id",
      organizationId: "organization-id",
      instructions: "Answer delegated questions.",
      model: "mock-model",
      revision: 1,
      deletedTemperature: 0,
      providerOptions: { temperature: 0.6 },
      documentsRagMode: DocumentsRagMode.None,
    }
    const parentAgent = { ...childAgent, id: "parent-agent-id", name: "Orchestrator" }
    const parentAgentSettings = {
      ...childAgentSettings,
      id: "parent-agent-id-settings",
      providerOptions: { temperature: 0.3 },
    }
    const childConfigs: unknown[] = []

    const { tools } = await buildSubAgentTools({
      activeAgentController: {
        setActiveAgent: async () => undefined,
        clearActiveAgentIfCurrent: async () => undefined,
      },
      formReader: { findOne: async () => null },
      agentSessionScope: {
        agent: parentAgent,
        agentSettings: parentAgentSettings,
        session: { id: "session-id", traceId: "trace-id", organizationId: "organization-id" },
        connectScope: { organizationId: "organization-id", projectId: "project-id" },
      } as never,
      agentSubAgentsService: {
        listSubAgents: jest.fn().mockResolvedValue([
          {
            id: "sub-agent-id",
            parentAgentId: parentAgent.id,
            childAgentId: childAgent.id,
            toolName: "ask_helpful_assistant",
            description: "Ask the helpful assistant.",
            enabled: true,
            childAgent,
          },
        ]),
      } as never,
      buildLLMConfig: (params) => params as never,
      conversationAgentSessionsService: { findOrCreateSubSession: jest.fn() } as never,
      agentSettingsService: {
        getProduction: jest.fn().mockResolvedValue(childAgentSettings),
        listAgentIdsInProduction: jest.fn().mockResolvedValue(new Set([childAgent.id])),
      } as never,
      buildTools: async () => ({
        toolDescriptions: {},
        hasSubAgentTools: false,
        promptSections: [],
        tools: [],
      }),
      generateMasterPrompt: () => "system prompt",
      getProviderForModel: () =>
        ({
          streamChatResponse: async function* ({ config }) {
            childConfigs.push(config)
            yield "answer"
          },
        }) as never,
      onExecute: () => undefined,
      projectsService: {
        hasFeature: jest.fn().mockResolvedValue(true),
        getLlmFeatures: jest.fn().mockResolvedValue({}),
      } as never,
    })

    await toolNamed(tools, "ask_helpful_assistant").execute(
      { task: "Help with pricing.", context: "" },
      callContext,
    )

    expect(childConfigs).toHaveLength(1)
    expect(childConfigs[0]).toMatchObject({ modelOptions: { temperature: 0.6 } })
  })

  it.each([
    [
      "has no document tag filter",
      null,
      "Answer delegated questions about {{area}}.",
      null,
      undefined,
      "Answer delegated questions about .",
    ],
    [
      "has a default for its own variable",
      null,
      "Answer delegated questions about {{area}}.",
      { area: "pricing" },
      undefined,
      "Answer delegated questions about pricing.",
    ],
    [
      "has a document tag filter",
      { tagIds: ["europe-tag"] },
      "Answer delegated questions about {{document_tag_filter}}.",
      null,
      { tagId: "europe-tag", tagName: "Europe", tagIds: ["europe-tag"] },
      "Answer delegated questions about Europe.",
    ],
  ])("gives a sub-agent that %s its own document tag filter", async (_label, documentTagFilter, instructions, variables, expected, prompt) => {
    const childAgent = {
      id: "child-agent-id",
      projectId: "project-id",
      organizationId: "organization-id",
      name: "Helpful Assistant",
      type: "conversation",
      documentTags: [{ id: "europe-tag", name: "Europe" }],
    }
    const childAgentSettings = {
      id: "child-agent-id-settings",
      projectId: "project-id",
      organizationId: "organization-id",
      instructions,
      model: "mock-model",
      revision: 1,
      deletedTemperature: 0,
      documentsRagMode: DocumentsRagMode.Tags,
      documentTagFilter,
      variables,
    }
    const parentAgent = { ...childAgent, id: "parent-agent-id", name: "Orchestrator" }
    const childScopes: unknown[] = []
    const childPrompts: string[] = []

    const { tools } = await buildSubAgentTools({
      activeAgentController: {
        setActiveAgent: async () => undefined,
        clearActiveAgentIfCurrent: async () => undefined,
      },
      formReader: { findOne: async () => null },
      agentSessionScope: {
        agent: parentAgent,
        agentSettings: {
          ...childAgentSettings,
          id: "parent-agent-id-settings",
          instructions: "Route questions.",
          documentsRagMode: DocumentsRagMode.Tags,
          documentTagFilter: { tagIds: ["europe-tag", "parent-tag"] },
        },
        documentTagFilter: {
          tagId: "europe-tag",
          tagName: "Europe",
          tagIds: ["europe-tag", "parent-tag"],
        },
        session: { id: "session-id", traceId: "trace-id", organizationId: "organization-id" },
        connectScope: { organizationId: "organization-id", projectId: "project-id" },
      } as never,
      agentSubAgentsService: {
        listSubAgents: jest.fn().mockResolvedValue([
          {
            id: "sub-agent-id",
            parentAgentId: parentAgent.id,
            childAgentId: childAgent.id,
            toolName: "ask_helpful_assistant",
            description: "Ask the helpful assistant.",
            enabled: true,
            childAgent,
          },
        ]),
      } as never,
      buildLLMConfig: (params) => params as never,
      conversationAgentSessionsService: { findOrCreateSubSession: jest.fn() } as never,
      agentSettingsService: {
        getProduction: jest.fn().mockResolvedValue(childAgentSettings),
        listAgentIdsInProduction: jest.fn().mockResolvedValue(new Set([childAgent.id])),
      } as never,
      buildTools: async ({
        agentSessionScope,
      }: {
        agentSessionScope: { documentTagFilter?: unknown }
      }) => {
        childScopes.push(agentSessionScope.documentTagFilter)
        return { toolDescriptions: {}, hasSubAgentTools: false, promptSections: [], tools: [] }
      },
      generateMasterPrompt: ({ agentSettings }) => {
        childPrompts.push(agentSettings.instructions)
        return "system prompt"
      },
      getProviderForModel: () =>
        ({
          streamChatResponse: async function* () {
            yield "answer"
          },
        }) as never,
      onExecute: () => undefined,
      projectsService: {
        hasFeature: jest.fn().mockResolvedValue(true),
        getLlmFeatures: jest.fn().mockResolvedValue({}),
      } as never,
    })

    await toolNamed(tools, "ask_helpful_assistant").execute(
      { task: "Help with refunds.", context: "" },
      callContext,
    )

    expect(childScopes).toEqual([expected])
    expect(childPrompts).toEqual([prompt])
  })

  it("uses the sub-agent tool name as the notification key for child tool executions", async () => {
    const toolExecutions: ToolExecutionLog[] = []
    const childAgent = {
      id: "child-agent-id",
      projectId: "project-id",
      organizationId: "organization-id",
      name: "Helpful Assistant",
      type: "conversation",
    }
    const childAgentSettings = {
      id: "child-agent-id-settings",
      projectId: "project-id",
      organizationId: "organization-id",
      instructions: "Answer delegated questions.",
      model: "mock-model",
      revision: 1,
      deletedTemperature: 0,
      documentsRagMode: DocumentsRagMode.None,
    }
    const parentAgent = {
      ...childAgent,
      id: "parent-agent-id",
      name: "Orchestrator",
    }
    const parentAgentSettings = {
      ...childAgentSettings,
      id: "parent-agent-id-settings",
    }

    const { tools } = await buildSubAgentTools({
      activeAgentController: {
        setActiveAgent: async () => undefined,
        clearActiveAgentIfCurrent: async () => undefined,
      },
      formReader: { findOne: async () => null },
      agentSessionScope: {
        agent: parentAgent,
        agentSettings: parentAgentSettings,
        session: { id: "session-id", traceId: "trace-id", organizationId: "organization-id" },
        connectScope: { organizationId: "organization-id", projectId: "project-id" },
      } as never,
      agentSubAgentsService: {
        listSubAgents: jest.fn().mockResolvedValue([
          {
            id: "sub-agent-id",
            parentAgentId: parentAgent.id,
            childAgentId: childAgent.id,
            toolName: "ask_helpful_assistant",
            description: "Ask the helpful assistant.",
            enabled: true,
            childAgent,
          },
        ]),
      } as never,
      buildLLMConfig: (params) => params as never,
      conversationAgentSessionsService: {
        findOrCreateSubSession: jest.fn(),
      } as never,
      agentSettingsService: {
        getProduction: jest.fn().mockResolvedValue(childAgentSettings),
        listAgentIdsInProduction: jest.fn().mockResolvedValue(new Set([childAgent.id])),
      } as never,
      buildTools: async ({
        onExecute,
      }: {
        onExecute: (toolExecution: ToolExecutionLog) => void
      }) => ({
        toolDescriptions: {},
        hasSubAgentTools: false,
        promptSections: [],
        tools: [
          defineTool({
            name: "child_lookup",
            description: "Look up child context.",
            inputSchema: z.object({ query: z.string() }),
            execute: async (input) => {
              onExecute({ toolName: "child_lookup", arguments: input })
              return "child context"
            },
          }),
        ],
      }),
      generateMasterPrompt: () => "system prompt",
      getProviderForModel: () =>
        ({
          streamChatResponse: async function* ({ config }) {
            expect(config.tools).toBeDefined()
            await toolNamed(config.tools, "child_lookup").execute({ query: "pricing" }, callContext)
            yield "answer"
          },
        }) as never,
      onExecute: (toolExecution) => {
        toolExecutions.push(toolExecution)
      },
      projectsService: {
        hasFeature: jest.fn().mockResolvedValue(true),
        getLlmFeatures: jest.fn().mockResolvedValue({}),
      } as never,
    })

    await toolNamed(tools, "ask_helpful_assistant").execute(
      { task: "Help with pricing.", context: "" },
      callContext,
    )

    expect(toolExecutions).toEqual([
      {
        toolName: "ask_helpful_assistant",
        arguments: { task: "Help with pricing.", context: "" },
      },
      {
        toolName: "child_lookup",
        notifyToolName: "ask_helpful_assistant",
        arguments: { query: "pricing" },
      },
    ])
  })

  it("runs a fillForm-enabled sub-agent against a dedicated conversation sub-session and prompts it to fill the form", async () => {
    const childAgent = {
      id: "form-filler-agent-id",
      projectId: "project-id",
      organizationId: "organization-id",
      name: "Intake Assistant",
      type: "conversation",
    }
    const childAgentSettings = {
      id: "form-filler-agent-id-settings",
      projectId: "project-id",
      organizationId: "organization-id",
      instructions: "Collect the user details.",
      model: "mock-model",
      deletedTemperature: 0,
      revision: 1,
      documentsRagMode: DocumentsRagMode.None,
      fillFormEnabled: true,
      outputJsonSchema: { type: "object", properties: {} },
    }
    const parentAgent = {
      ...childAgent,
      id: "parent-agent-id",
      name: "Orchestrator",
    }
    const parentAgentSettings = {
      ...childAgentSettings,
      id: "parent-agent-id-settings",
      fillFormEnabled: false,
    }

    const subSession = {
      id: "sub-session-id",
      traceId: "sub-trace-id",
      organizationId: "organization-id",
      type: "playground",
      result: null,
      messages: [],
    }
    const findOrCreateSubSession = jest.fn().mockResolvedValue(subSession)
    let capturedMessages: LLMChatMessage[] = []
    let capturedCallContext:
      | {
          traceId: string
          agentSessionId: string
          parentSessionId?: string
        }
      | undefined
    let capturedMetadata: AdditionalMetadata | undefined

    const { tools } = await buildSubAgentTools({
      activeAgentController: {
        setActiveAgent: async () => undefined,
        clearActiveAgentIfCurrent: async () => undefined,
      },
      formReader: { findOne: async () => null },
      agentSessionScope: {
        agent: parentAgent,
        agentSettings: parentAgentSettings,
        session: {
          id: "parent-session-id",
          traceId: "parent-trace-id",
          organizationId: "organization-id",
          userId: "user-id",
          type: "playground",
          messages: [],
        },
        connectScope: { organizationId: "organization-id", projectId: "project-id" },
      } as never,
      agentSubAgentsService: {
        listSubAgents: jest.fn().mockResolvedValue([
          {
            id: "sub-agent-id",
            parentAgentId: parentAgent.id,
            childAgentId: childAgent.id,
            toolName: "ask_intake_form",
            description: "Ask the intake form agent.",
            enabled: true,
            childAgent,
          },
        ]),
      } as never,
      buildLLMConfig: (params) => params as never,
      conversationAgentSessionsService: { findOrCreateSubSession } as never,
      agentSettingsService: {
        getProduction: jest.fn().mockResolvedValue(childAgentSettings),
        listAgentIdsInProduction: jest.fn().mockResolvedValue(new Set([childAgent.id])),
      } as never,
      buildTools: async () => ({
        toolDescriptions: {},
        tools: [],
        hasSubAgentTools: false,
        promptSections: [],
      }),
      generateMasterPrompt: () => "system prompt",
      getProviderForModel: () =>
        ({
          streamChatResponse: async function* ({ messages, callContext, additionalMetadata }) {
            capturedMessages = messages
            capturedCallContext = callContext
            capturedMetadata = additionalMetadata
            yield "form answer"
          },
        }) as never,
      onExecute: () => {},
      projectsService: {
        hasFeature: jest.fn().mockResolvedValue(true),
        getLlmFeatures: jest.fn().mockResolvedValue({}),
      } as never,
    })

    const result = (await toolNamed(tools, "ask_intake_form").execute(
      { task: "My name is Alex.", context: "" },
      callContext,
    )) as { answer: string }

    expect(findOrCreateSubSession).toHaveBeenCalledWith({
      connectScope: { organizationId: "organization-id", projectId: "project-id" },
      agentId: "form-filler-agent-id",
      userId: "user-id",
      parentSessionId: "parent-session-id",
      type: "playground",
    })
    expect(capturedMessages).toHaveLength(1)
    expect(capturedMessages[0]?.role).toBe("user")
    expect(messageText(capturedMessages[0] ?? { role: "tool", results: [] })).toContain(
      "My name is Alex.",
    )
    expect(messageText(capturedMessages[0] ?? { role: "tool", results: [] })).toContain("fillForm")
    expect(result.answer).toBe("form answer")
    // The fillForm-enabled sub-agent gets its own dedicated trace (the
    // sub-session's), linked back to the parent run via a tag and parentSessionId.
    expect(capturedCallContext?.traceId).toBe("sub-trace-id")
    expect(capturedCallContext?.agentSessionId).toBe("sub-session-id")
    expect(capturedCallContext?.parentSessionId).toBe("parent-session-id")
    expect(capturedMetadata?.agent?.parent?.trace).toBe("parent-trace-id")
    expect(capturedMetadata?.agent?.class).toBe("sub-agent")
  })

  it("runs a conversation sub-agent against a dedicated conversation sub-session", async () => {
    const childAgent = {
      id: "conversation-agent-id",
      projectId: "project-id",
      organizationId: "organization-id",
      name: "Pricing Expert",
      type: "conversation",
    }
    const childAgentSettings = {
      id: "conversation-agent-id-settings",
      projectId: "project-id",
      organizationId: "organization-id",
      instructions: "Answer pricing questions.",
      model: "mock-model",
      revision: 1,
      deletedTemperature: 0,
      documentsRagMode: DocumentsRagMode.None,
    }
    const parentAgent = {
      ...childAgent,
      id: "parent-agent-id",
      name: "Orchestrator",
    }
    const parentAgentSettings = {
      ...childAgentSettings,
      id: "parent-agent-id-settings",
    }

    const subSession = {
      id: "sub-session-id",
      traceId: "sub-trace-id",
      organizationId: "organization-id",
      type: "playground",
      messages: [],
    }
    const findOrCreateSubSession = jest.fn().mockResolvedValue(subSession)
    let capturedMessages: LLMChatMessage[] = []
    let capturedCallContext:
      | {
          traceId: string
          agentSessionId: string
          parentSessionId?: string
        }
      | undefined
    let capturedMetadata: AdditionalMetadata | undefined

    const { tools } = await buildSubAgentTools({
      activeAgentController: {
        setActiveAgent: async () => undefined,
        clearActiveAgentIfCurrent: async () => undefined,
      },
      formReader: { findOne: async () => null },
      agentSessionScope: {
        agent: parentAgent,
        agentSettings: parentAgentSettings,
        session: {
          id: "parent-session-id",
          traceId: "parent-trace-id",
          organizationId: "organization-id",
          userId: "user-id",
          type: "playground",
          messages: [],
        },
        connectScope: { organizationId: "organization-id", projectId: "project-id" },
      } as never,
      agentSubAgentsService: {
        listSubAgents: jest.fn().mockResolvedValue([
          {
            id: "sub-agent-id",
            parentAgentId: parentAgent.id,
            childAgentId: childAgent.id,
            toolName: "ask_pricing_expert",
            description: "Ask the pricing expert.",
            enabled: true,
            childAgent,
          },
        ]),
      } as never,
      buildLLMConfig: (params) => params as never,
      conversationAgentSessionsService: { findOrCreateSubSession } as never,
      agentSettingsService: {
        getProduction: jest.fn().mockResolvedValue(childAgentSettings),
        listAgentIdsInProduction: jest.fn().mockResolvedValue(new Set([childAgent.id])),
      } as never,
      buildTools: async () => ({
        toolDescriptions: {},
        tools: [],
        hasSubAgentTools: false,
        promptSections: [],
      }),
      generateMasterPrompt: () => "system prompt",
      getProviderForModel: () =>
        ({
          streamChatResponse: async function* ({ messages, callContext, additionalMetadata }) {
            capturedMessages = messages
            capturedCallContext = callContext
            capturedMetadata = additionalMetadata
            yield "pricing answer"
          },
        }) as never,
      onExecute: () => {},
      projectsService: {
        hasFeature: jest.fn().mockResolvedValue(true),
        getLlmFeatures: jest.fn().mockResolvedValue({}),
      } as never,
    })

    const result = (await toolNamed(tools, "ask_pricing_expert").execute(
      { task: "How much is the pro plan?", context: "" },
      callContext,
    )) as { answer: string }

    expect(findOrCreateSubSession).toHaveBeenCalledWith({
      connectScope: { organizationId: "organization-id", projectId: "project-id" },
      agentId: "conversation-agent-id",
      userId: "user-id",
      parentSessionId: "parent-session-id",
      type: "playground",
    })
    expect(capturedMessages).toHaveLength(1)
    expect(capturedMessages[0]?.role).toBe("user")
    expect(messageText(capturedMessages[0] ?? { role: "tool", results: [] })).toContain(
      "How much is the pro plan?",
    )
    expect(result.answer).toBe("pricing answer")
    // The conversation sub-agent gets its own dedicated trace (the sub-session's),
    // linked back to the parent run via a tag and parentSessionId.
    expect(capturedCallContext?.traceId).toBe("sub-trace-id")
    expect(capturedCallContext?.agentSessionId).toBe("sub-session-id")
    expect(capturedCallContext?.parentSessionId).toBe("parent-session-id")
    expect(capturedMetadata?.agent?.parent?.trace).toBe("parent-trace-id")
    expect(capturedMetadata?.agent?.class).toBe("sub-agent")
  })

  it("does not offer a sub-agent that was never published", async () => {
    const childAgent = {
      id: "draft-copy-agent-id",
      projectId: "project-id",
      organizationId: "organization-id",
      name: "Helpful Assistant",
      type: "conversation",
    }
    const parentAgent = { ...childAgent, id: "parent-agent-id", name: "Orchestrator" }
    const getProduction = jest.fn()

    const { tools, hasSubAgentTools, handoffCandidates } = await buildSubAgentTools({
      activeAgentController: {
        setActiveAgent: async () => undefined,
        clearActiveAgentIfCurrent: async () => undefined,
      },
      formReader: { findOne: async () => null },
      agentSessionScope: {
        agent: parentAgent,
        session: { id: "session-id", traceId: "trace-id", organizationId: "organization-id" },
        connectScope: { organizationId: "organization-id", projectId: "project-id" },
      } as never,
      agentSubAgentsService: {
        listSubAgents: jest.fn().mockResolvedValue([
          {
            id: "relay-sub-agent-id",
            parentAgentId: parentAgent.id,
            childAgentId: childAgent.id,
            toolName: "ask_helpful_assistant",
            description: "Ask the helpful assistant.",
            enabled: true,
            mode: "relay",
            childAgent,
          },
          {
            id: "handoff-sub-agent-id",
            parentAgentId: parentAgent.id,
            childAgentId: childAgent.id,
            toolName: "hand_over_to_helpful_assistant",
            description: "Hand the conversation over.",
            enabled: true,
            mode: "handoff",
            childAgent,
          },
        ]),
      } as never,
      buildLLMConfig: (params) => params as never,
      conversationAgentSessionsService: { findOrCreateSubSession: jest.fn() } as never,
      agentSettingsService: {
        getProduction,
        listAgentIdsInProduction: jest.fn().mockResolvedValue(new Set<string>()),
      } as never,
      buildTools: jest.fn() as never,
      generateMasterPrompt: () => "system prompt",
      getProviderForModel: jest.fn() as never,
      onExecute: () => undefined,
      projectsService: {
        hasFeature: jest.fn().mockResolvedValue(true),
        getLlmFeatures: jest.fn().mockResolvedValue({}),
      } as never,
    })

    expect(tools).toEqual([])
    expect(hasSubAgentTools).toBe(false)
    expect(handoffCandidates).toEqual([])
    expect(getProduction).not.toHaveBeenCalled()
  })
})
