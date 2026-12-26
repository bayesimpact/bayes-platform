import { Logger } from "@nestjs/common"
import { trace } from "@opentelemetry/api"
import type {
  BuildLLMConfigParams,
  LLMCallContext,
  LLMConfig,
  LLMFeatures,
  LLMProvider,
} from "@/common/interfaces/llm-provider.interface"
import { substitutePromptVariables } from "@/common/utils/prompt-variables"
import type { Agent } from "@/domains/agents/agent.entity"
import type { ConversationAgentSessionsService } from "@/domains/agents/conversation-agent-sessions/conversation-agent-sessions.service"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import type { AgentSettingsService } from "@/domains/agents/settings/agent-settings.service"
import type { AgentSubAgent } from "@/domains/agents/sub-agents/agent-sub-agent.entity"
import type { AgentSubAgentsService } from "@/domains/agents/sub-agents/agent-sub-agents.service"
import type { ProjectsService } from "@/domains/projects/projects.service"
import { type Tool, userMessage } from "@/external/llm/harness"
import { telemetryAdditionalMetadata, telemetryTraceUrl } from "@/external/llm/telemetry"
import { resolveSubAgentDocumentTagFilter, subAgentPromptValues } from "./document-tag-filter"
import { isLLMVisibleMessage } from "./llm-visible-message.helper"
import type { AgentSessionScope, OnExecute, StreamingSession } from "./streaming-session.types"
import { sessionKeepsCountersOnly } from "./streaming-session.types"
import type { ActiveAgentController } from "./tools/active-agent-controller"
import {
  type HandoffFormReader,
  type HandoffTurnState,
  handoffTool,
  handoffToolInstruction,
} from "./tools/handoff.tool"
import {
  createInlineCitationExtractor,
  createPassthroughCitationExtractor,
} from "./tools/inline-citations"
import { type SubAgentToolInput, subAgentTool } from "./tools/sub-agent.tool"
import { runTurnClassification, type TurnClassificationContext } from "./tools/turn-classification"

const logger = new Logger("SubAgentTools")
const tracer = trace.getTracer("bayes-platform-sub-agent")

export type BuiltTools = {
  /** The tools of the turn. Each tool's role says how its call weighs on the turn. */
  tools: Tool[] | undefined
  /**
   * What the post-turn classification needs (chunks registry, session
   * metadata target). Absent when the turn records nothing about itself
   * (a sub-agent without source reporting).
   */
  turnClassification?: TurnClassificationContext
  mcpClose?: () => Promise<void>
  toolDescriptions: Record<string, string>
  hasSubAgentTools: boolean
  /** Sections built from the conversation's state, appended to the master prompt. */
  promptSections: string[]
}

type BuildLLMConfig = (params: BuildLLMConfigParams) => LLMConfig

type GenerateMasterPrompt = (params: {
  agent: Agent
  agentSettings: AgentSettings
  toolDescriptions?: Record<string, string>
  toolNames: string[]
}) => string

type BuildTools = (params: {
  agentSessionScope: AgentSessionScope
  includeSessionMetadataTools?: boolean
  includeSubAgentTools?: boolean
  getProviderForModel: (model: string) => LLMProvider
  buildLLMConfig: (params: BuildLLMConfigParams) => LLMConfig
  onExecute: OnExecute
  priorityCallsEnabled: boolean
  llmFeatures: LLMFeatures
}) => Promise<BuiltTools>

export async function buildSubAgentTools({
  agentSubAgentsService,
  buildLLMConfig,
  buildTools,
  conversationAgentSessionsService,
  agentSettingsService,
  generateMasterPrompt,
  getProviderForModel,
  onExecute,
  projectsService,
  agentSessionScope,
  activeAgentController,
  formReader,
}: {
  agentSessionScope: AgentSessionScope
  agentSubAgentsService: AgentSubAgentsService
  buildLLMConfig: BuildLLMConfig
  buildTools: BuildTools
  conversationAgentSessionsService: ConversationAgentSessionsService
  agentSettingsService: AgentSettingsService
  generateMasterPrompt: GenerateMasterPrompt
  getProviderForModel: (model: string) => LLMProvider
  onExecute: OnExecute
  projectsService: ProjectsService
  /** Where a handoff records the active agent (the session's own table). */
  activeAgentController: ActiveAgentController
  /** Tells a handoff tool whether the child already concluded in this conversation. */
  formReader: HandoffFormReader
}): Promise<{
  /** The relay tools, and the handoff tools whose call ends the turn (their `terminal` role). */
  tools: Tool[]
  toolDescriptions: Record<string, string>
  hasSubAgentTools: boolean
  /** The handoff links, for the post-turn check of a hand-over announced without its tool. */
  handoffCandidates: Array<{ toolName: string; agentId: string; agentName: string }>
  /** Shared by the handoff tools of the turn: which sub-agent took over, if any. */
  handoffTurnState: HandoffTurnState
}> {
  const { agent, connectScope } = agentSessionScope
  const hasAgentOrchestration = await projectsService.hasFeature({
    connectScope,
    feature: "agent-orchestration",
  })
  if (!hasAgentOrchestration) {
    return {
      tools: [],
      toolDescriptions: {},
      hasSubAgentTools: false,
      handoffCandidates: [],
      handoffTurnState: {},
    }
  }
  const llmFeatures = await projectsService.getLlmFeatures(connectScope)

  const subAgents = await agentSubAgentsService.listSubAgents({
    connectScope,
    parentAgent: agent,
  })
  // A sub-agent answers with its published settings: one that was never published, such as a
  // fresh copy, is not offered until it is.
  const publishedChildAgentIds = await agentSettingsService.listAgentIdsInProduction({
    connectScope,
    agentIds: subAgents.map((subAgent) => subAgent.childAgentId),
  })
  const tools: Tool[] = []
  const toolDescriptions: Record<string, string> = {}
  const handoffTurnState: HandoffTurnState = {}
  const handoffCandidates: Array<{ toolName: string; agentId: string; agentName: string }> = []

  for (const subAgent of subAgents) {
    if (!subAgent.enabled) continue
    if (subAgent.childAgent.type === "extraction") continue
    if (!publishedChildAgentIds.has(subAgent.childAgentId)) {
      logger.log(
        `Sub-agent ${subAgent.childAgentId} of agent ${agent.id} was never published; ${subAgent.toolName} is not offered`,
      )
      continue
    }

    if (subAgent.mode === "handoff") {
      // A sub-agent answering as the active agent keeps its relay links but
      // cannot hand the conversation further: the conclusion always returns
      // to the session's own agent, so a nested handoff would skip a level.
      if (agentSessionScope.handoff) continue
      const description = [subAgent.description, handoffToolInstruction(subAgent.childAgent.name)]
        .filter(Boolean)
        .join(" ")
      tools.push(
        handoffTool({
          subAgent,
          description,
          connectScope,
          sessionId: agentSessionScope.session.id,
          activeAgentController,
          formReader,
          turnState: handoffTurnState,
          onExecute,
        }),
      )
      toolDescriptions[subAgent.toolName] = description
      handoffCandidates.push({
        toolName: subAgent.toolName,
        agentId: subAgent.childAgent.id,
        agentName: subAgent.childAgent.name,
      })
      continue
    }

    const description = subAgent.description
    tools.push(
      subAgentTool({
        description,
        toolName: subAgent.toolName,
        onExecute,
        execute: (input) =>
          runSubAgentTool({
            agentSessionScope,
            buildLLMConfig,
            buildTools,
            conversationAgentSessionsService,
            agentSettingsService,
            generateMasterPrompt,
            getProviderForModel,
            input,
            onExecute,
            subAgent,
            llmFeatures,
          }),
      }),
    )
    toolDescriptions[subAgent.toolName] = description
  }

  return {
    tools,
    toolDescriptions,
    hasSubAgentTools: tools.length > 0,
    handoffCandidates,
    handoffTurnState,
  }
}

async function runSubAgentTool({
  agentSessionScope,
  buildLLMConfig,
  buildTools,
  conversationAgentSessionsService,
  agentSettingsService,
  generateMasterPrompt,
  getProviderForModel,
  input,
  onExecute,
  subAgent,
  llmFeatures,
}: {
  agentSessionScope: AgentSessionScope
  buildLLMConfig: BuildLLMConfig
  buildTools: BuildTools
  conversationAgentSessionsService: ConversationAgentSessionsService
  agentSettingsService: AgentSettingsService
  generateMasterPrompt: GenerateMasterPrompt
  getProviderForModel: (model: string) => LLMProvider
  input: SubAgentToolInput
  onExecute: OnExecute
  subAgent: AgentSubAgent
  llmFeatures: LLMFeatures
}): Promise<Record<string, unknown>> {
  const childAgent = subAgent.childAgent
  if (childAgent.type === "extraction") {
    throw new Error(
      `Sub-agent "${childAgent.name}" (${childAgent.id}) is an extraction agent, which is not supported as a sub-agent.`,
    )
  }
  const childAgentSettings = await agentSettingsService.getProduction({
    connectScope: agentSessionScope.connectScope,
    agentId: childAgent.id,
  })

  // Each sub-agent gets its own persistent sub-session, keyed to the parent
  // session: it carries trace continuity and, for fillForm-enabled sub-agents,
  // owns the form they fill across parent turns (conversation_form).
  const childSession: StreamingSession = await resolveConversationSubSession({
    agentSessionScope,
    childAgent,
    conversationAgentSessionsService,
  })

  const childScope: AgentSessionScope = {
    ...agentSessionScope,
    agent: childAgent,
    agentSettings: childAgentSettings,
    session: childSession,
    // The parent's tag narrows only a sub-agent that has a document tag filter of its own.
    documentTagFilter: resolveSubAgentDocumentTagFilter(
      childAgentSettings,
      agentSessionScope.documentTagFilter,
      childAgent.documentTags ?? [],
    ),
  }

  // Dedicated trace id for the sub-agent run. A form or conversation sub-agent
  // reuses its persistent sub-session trace id (so all of its turns land in one
  // trace); any other sub-agent gets a fresh trace id per invocation.
  const subAgentTraceId = childSession.traceId

  // Point from the parent's tool call to the sub-agent's own trace. The AI SDK
  // runs this tool inside an `ai.toolCall` span; the attributes set on it give a
  // copyable pointer from the parent trace to the child's.
  const activeSpan = trace.getActiveSpan()
  activeSpan?.setAttribute("ai.telemetry.metadata.subAgentTraceId", subAgentTraceId)
  const subAgentTraceUrl = telemetryTraceUrl(subAgentTraceId)
  if (subAgentTraceUrl) {
    activeSpan?.setAttribute("ai.telemetry.metadata.subAgentTraceUrl", subAgentTraceUrl)
  }

  const { tools, mcpClose, toolDescriptions, turnClassification } = await buildTools({
    agentSessionScope: childScope,
    includeSessionMetadataTools: false,
    includeSubAgentTools: false,
    buildLLMConfig,
    getProviderForModel,
    onExecute: (toolExecution) =>
      onExecute({
        ...toolExecution,
        notifyToolName: subAgent.toolName,
      }),
    priorityCallsEnabled: childAgentSettings.priorityCallsEnabled,
    llmFeatures,
  })

  try {
    const toolNames = tools?.map((tool) => tool.name) ?? []
    const systemPrompt = generateMasterPrompt({
      agent: childAgent,
      // No raw {{placeholder}} reaches the model: the child's defaults and its filter's tag fill
      // their own, the rest are blank.
      agentSettings: {
        ...childAgentSettings,
        instructions: substitutePromptVariables(
          childAgentSettings.instructions,
          subAgentPromptValues(childAgentSettings, childScope.documentTagFilter),
        ),
      },
      toolNames,
      toolDescriptions,
    })

    const config = buildLLMConfig({
      systemPrompt,
      model: childAgentSettings.model,
      modelOptions: childAgentSettings.providerOptions,
      tools,
      priorityCallsEnabled: childAgentSettings.priorityCallsEnabled,
      llmFeatures,
    })

    const callContext = buildSubAgentCallContext({
      childAgent,
      childAgentSettings,
      agentSessionScope,
      childSession,
      subAgentTraceId,
    })
    const additionalMetadata = telemetryAdditionalMetadata({
      agent: childAgent,
      agentSettings: childAgentSettings,
      agentClass: "sub-agent",
      parent: {
        agent: agentSessionScope.agent,
        agentSettings: agentSessionScope.agentSettings,
        trace: agentSessionScope.session.traceId,
      },
    })

    logger.log(
      `Sub-agent "${childAgent.name}" (${childAgent.id}) trace: ${telemetryTraceUrl(subAgentTraceId) ?? subAgentTraceId} ` +
        `(parent "${agentSessionScope.agent.name}" trace: ${telemetryTraceUrl(agentSessionScope.session.traceId) ?? agentSessionScope.session.traceId})`,
    )

    // Run the sub-agent's LLM call inside a fresh OTEL root span so its spans get
    // their own OTEL trace id. A trace backend attaches an OTEL trace to a single
    // session; detaching here lets the sub-agent's advertised trace id
    // (subAgentTraceId) group its own spans instead of collapsing into the parent's.
    return await tracer.startActiveSpan(
      `sub-agent ${childAgent.name}`,
      { root: true },
      async (rootSpan) => {
        try {
          const recentConversation = buildRecentParentConversation(agentSessionScope.session)
          const subAgentPrompt = buildSubAgentPrompt(input, childAgentSettings, recentConversation)
          const provider = getProviderForModel(config.model)
          const chunks = provider.streamChatResponse({
            messages: [userMessage(subAgentPrompt)],
            config,
            callContext,
            additionalMetadata,
          })

          // The child's inline citations are stripped from the answer the
          // parent reads, and its sources (when it reports them) are logged
          // on the parent turn like any of its tool executions.
          const citations = turnClassification?.retrievedChunksRegistry
            ? createInlineCitationExtractor()
            : createPassthroughCitationExtractor()
          let answer = ""
          for await (const chunk of chunks) answer += citations.feed(chunk)
          answer += citations.flush()

          if (turnClassification) {
            await runTurnClassification({
              context: turnClassification,
              provider,
              buildConfig: (classifierSystemPrompt) =>
                buildLLMConfig({
                  systemPrompt: classifierSystemPrompt,
                  model: childAgentSettings.model,
                  modelOptions: provider.getInternalCallModelOptions(childAgentSettings.model),
                  priorityCallsEnabled: childAgentSettings.priorityCallsEnabled,
                  llmFeatures,
                }),
              callContext,
              additionalMetadata,
              earlierMessages: [],
              userMessage: subAgentPrompt,
              answerText: answer,
              citedChunkAliases: citations.citedAliases(),
            })
          }
          return { answer }
        } finally {
          rootSpan.end()
        }
      },
    )
  } finally {
    await mcpClose?.()
  }
}

/**
 * Finds or creates the conversation session used when a parent agent delegates
 * to a conversation sub-agent. The session is keyed to the parent session so the
 * sub-agent's runs land in one persistent trace across parent turns. Falls back
 * to the parent session when the parent has no user context (e.g. public
 * sessions), where a user-scoped sub-session can't be made.
 */
async function resolveConversationSubSession({
  agentSessionScope,
  childAgent,
  conversationAgentSessionsService,
}: {
  agentSessionScope: AgentSessionScope
  childAgent: Agent
  conversationAgentSessionsService: ConversationAgentSessionsService
}): Promise<StreamingSession> {
  const { connectScope, session: parentSession } = agentSessionScope
  if (!("userId" in parentSession) || !("type" in parentSession)) {
    return parentSession
  }

  return conversationAgentSessionsService.findOrCreateSubSession({
    connectScope,
    agentId: childAgent.id,
    userId: parentSession.userId,
    parentSessionId: parentSession.id,
    type: parentSession.type,
  })
}

/**
 * Number of most-recent parent-session messages (user + assistant turns) surfaced
 * to a sub-agent. The parent LLM's paraphrased task/context is often too vague, so
 * the sub-agent also gets the verbatim tail of the real conversation to work from.
 */
const RECENT_PARENT_MESSAGE_LIMIT = 10

/**
 * Maximum characters of a single parent message reproduced in the sub-agent
 * transcript. Message content is unbounded (text column), so without a cap a
 * pasted document would be re-sent to the sub-agent on every delegation.
 */
const RECENT_PARENT_MESSAGE_MAX_LENGTH = 2_000

/**
 * Renders the tail of the parent conversation (the exchanges between the user and
 * the parent assistant) as a plain transcript, applying the same message
 * eligibility rules as the parent's own LLM history (isLLMVisibleMessage).
 * Returns undefined when there is nothing to show.
 */
function buildRecentParentConversation(session: StreamingSession): string | undefined {
  const turns = (session.messages ?? [])
    .filter(isLLMVisibleMessage)
    .slice(-RECENT_PARENT_MESSAGE_LIMIT)
    .map(
      (message) =>
        `${message.role === "user" ? "User" : "Parent assistant"}: ${truncateMessageContent(message.content)}`,
    )

  return turns.length > 0 ? turns.join("\n\n") : undefined
}

function truncateMessageContent(content: string): string {
  const trimmed = content.trim()
  return trimmed.length > RECENT_PARENT_MESSAGE_MAX_LENGTH
    ? `${trimmed.slice(0, RECENT_PARENT_MESSAGE_MAX_LENGTH)} […]`
    : trimmed
}

/**
 * Builds the user-facing message handed to the sub-agent. The child agent's
 * master prompt is already supplied as the system prompt via the LLM config, so
 * this carries only the recent parent conversation, the delegated task, and the
 * instructions matching the child agent's configuration.
 */
function buildSubAgentPrompt(
  input: SubAgentToolInput,
  childAgentSettings: AgentSettings,
  recentConversation: string | undefined,
): string {
  const sections: (string | undefined)[] = [
    recentConversation
      ? `## Recent conversation\n\nThe latest exchanges between the user and the parent assistant:\n\n${recentConversation}`
      : undefined,
    `## Delegated task\n\n${input.task}`,
    input.context ? `## Task's context\n\n${input.context}` : undefined,
    buildSubAgentInstructions(childAgentSettings),
  ]

  return sections.filter((section): section is string => section !== undefined).join("\n\n")
}

/**
 * Instructions appended to the sub-agent prompt, telling the child agent how to
 * act on the delegated task and what to reply to the parent. A fillForm-enabled
 * child is driven as a form filler; any other child answers conversationally.
 */
function buildSubAgentInstructions(childAgentSettings: AgentSettings): string {
  if (childAgentSettings.fillFormEnabled) {
    return [
      "## Instructions",
      "",
      "1. Use the `fillForm` tool to record any field values you can extract from that user's latest answer(s).",
      "2. Read the resulting form state.",
      "3. Reply to the parent assistant with the single next question needed to fill a missing field — or, if nothing is missing, state explicitly that the form is complete.",
    ].join("\n")
  }
  return [
    "## Instructions",
    "",
    "Respond to the user on behalf of the parent assistant. Reply with a direct answer that the parent assistant can relay to the user. You have access to your own tools and context.",
  ].join("\n")
}

function buildSubAgentCallContext({
  childAgent,
  childAgentSettings,
  agentSessionScope,
  childSession,
  subAgentTraceId,
}: {
  agentSessionScope: AgentSessionScope
  childAgent: Agent
  childAgentSettings: AgentSettings
  childSession: StreamingSession
  subAgentTraceId: string
}): LLMCallContext {
  const { connectScope, session } = agentSessionScope

  // The sub-agent runs inside a fresh OTEL root span (see runSubAgentTool), so its
  // spans get their own OTEL trace id and group under this dedicated trace id
  // rather than collapsing into the parent's. `parentSessionId` and the
  // `parent-trace:` tag link back to the parent run for navigation.
  return {
    traceId: subAgentTraceId,
    agentSessionId: childSession.id,
    parentSessionId: session.id,
    agentId: childAgent.id,
    revision: childAgentSettings.revision,
    projectId: childAgent.projectId,
    organizationId: session?.organizationId ?? connectScope.organizationId,
    currentTurn: session?.messages?.filter((message) => message.role === "user").length ?? 0,
    ...(sessionKeepsCountersOnly(session) ? { countersOnly: true } : {}),
  }
}
