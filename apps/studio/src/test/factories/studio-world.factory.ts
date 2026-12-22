import type {
  AcceptTermsInputDto,
  AgentInvitationOutputDto,
  AgentMemberOutputDto,
  AgentModelsOutputDto,
  AgentVersionOutputDto,
  AnalyticsRangeDto,
  ConversationMessageOutputDto,
  ConversationSessionOutputDto,
  ConversationSubSessionOutputDto,
  CreateConversationInputDto,
  CreateTestCaseInputDto,
  CsvExtractionRecordOutputDto,
  CsvExtractionRunDetailOutputDto,
  CsvFileColumnOutputDto,
  DocumentTagOutputDto,
  EmbedConfigOutputDto,
  ExtractionDocumentOutputDto,
  ExtractionRunDetailOutputDto,
  ExtractionRunOutputDto,
  InvitationOutputDto,
  InviteAgentMembersInputDto,
  McpServerOutputDto,
  MemoryOutputDto,
  MeOutputDto,
  MessageFeedbackOutputDto,
  MyOrganizationOutputDto,
  MyProjectOutputDto,
  ProjectAgentOutputDto,
  ProjectEmbeddingModelOutputDto,
  ResourceLibraryOutputDto,
  ReviewedSessionOutputDto,
  ReviewSessionRowOutputDto,
  SubAgentInputDto,
  TestCaseDatasetOutputDto,
  UpdateAgentSettingsInputDto,
} from "@bayes-platform/studio-contracts"
import {
  AGENT_CREATE_PERMISSION,
  AGENT_EMBED_FEATURE_FLAG,
  AGENT_MCP_FEATURE_FLAG,
  AGENT_MEMORY_FEATURE_FLAG,
  AGENT_ORCHESTRATION_FEATURE_FLAG,
  DOCUMENT_READ_PERMISSION,
  DOCUMENT_UPDATE_PERMISSION,
  EMBEDDING_MODELS_FEATURE_FLAG,
  PRIORITY_CALLS_FEATURE_FLAG,
  PROJECT_ANALYTICS_FEATURE_FLAG,
  PROJECT_CREATE_PERMISSION,
  PROJECT_READ_PERMISSION,
  PROMPT_VARIABLES_FEATURE_FLAG,
  projectEmbeddingModelOutputSchema,
  STUDIO_UI_READ_PERMISSION,
  TOOL_NAMES,
} from "@bayes-platform/studio-contracts"
import { buildMe } from "./account.factory"
import { AGENT_ROLES, buildAgentInvitation, buildAgentMember } from "./agent-members.factory"
import {
  buildConversationMessage,
  buildConversationSession,
  buildCsvExtractionRun,
  buildExtractionRun,
  buildToolCall,
} from "./agent-sessions.factory"
import { buildAgentModels, buildAgentVersion, buildProjectAgent } from "./agents.factory"
import {
  buildCsvFileColumns,
  buildCsvRecord,
  buildCsvRecords,
  buildExtractionDocument,
  buildExtractionRunDetail,
  columnSchemaOf,
} from "./extractions.factory"
import { buildMessageFeedback } from "./feedback.factory"
import { buildInvitation, daysAgo } from "./invitations.factory"
import { buildMemory } from "./memories.factory"
import { buildMyOrganization, buildMyProject } from "./projects.factory"

/** What the analytics of an agent hold for one day, as `2026-11-03` (a UTC date). */
export type AgentAnalyticsDay = {
  date: string
  conversations: number
  averageQuestions: number
  emptySessions: number
  /** The conversations each category tagged that day, by the category's name. */
  categories: Record<string, number>
  /** The conversations no category tagged that day. */
  uncategorized: number
}

/** Everything the mocked API answers: the person's organizations, projects, agents and invitations. */
export type StudioWorld = {
  /** The signed-in person, for a world that names them: a default one otherwise. */
  me?: MeOutputDto
  organizations: MyOrganizationOutputDto[]
  projects: MyProjectOutputDto[]
  agents: ProjectAgentOutputDto[]
  /** The signed-in person's pending invitations. */
  myInvitations: InvitationOutputDto[]
  /** What the person answered to the terms here, oldest first. */
  termsAcceptances: AcceptTermsInputDto[]
  /** The person's playground conversations, by agent id: none for an agent with no entry. */
  conversationSessions: Record<string, ConversationSessionOutputDto[]>
  /** The messages of each playground conversation, by session id, oldest first. */
  messages: Record<string, ConversationMessageOutputDto[]>
  /** The sub-sessions of each playground conversation, by session id: none with no entry. */
  subSessions: Record<string, ConversationSubSessionOutputDto[]>
  /** The settings revision that wrote a reply, by message id: none for a message with no entry. */
  messageRevisions: Record<string, number>
  /** The person's playground extractions, by agent id: none for an agent with no entry. */
  extractionRuns: Record<string, ExtractionRunOutputDto[]>
  /** The person's playground extractions of a CSV file, by agent id. */
  csvExtractionRuns: Record<string, CsvExtractionRunDetailOutputDto[]>
  /** The documents the person uploaded for each extraction agent. */
  extractionDocuments: Record<string, ExtractionDocumentOutputDto[]>
  /** The detail of each extraction of a document, by its id. */
  extractionRunDetails: Record<string, ExtractionRunDetailOutputDto>
  /** The columns of each uploaded CSV file, by document id. */
  csvColumns: Record<string, CsvFileColumnOutputDto[]>
  /** The rows of each extraction of a CSV file, by run id. */
  csvRecords: Record<string, CsvExtractionRecordOutputDto[]>
  /** The revision each extraction started here asked for, oldest first. */
  extractionRevisions: (number | undefined)[]
  /** The versions of each agent's settings, by agent id: none for an agent with no entry. */
  agentVersions: Record<string, AgentVersionOutputDto[]>
  /** What each playground conversation started here was created with, oldest first. */
  startedConversations: CreateConversationInputDto[]
  /** The settings revision each reply asked here was sent with, oldest first. */
  replyRevisions: (number | undefined)[]
  /** The sessions a safety reviewer can open, by session id, whoever had them. */
  reviewedSessions: Record<string, ReviewedSessionOutputDto>
  /** The rows of the safety review list, by category id (`uncategorized` for none). */
  reviewSessionRows: Record<string, ReviewSessionRowOutputDto[]>
  /** The sessions opened for a safety review here, oldest first: each is recorded. */
  openedReviews: string[]
  /**
   * The members of each agent, by agent id. An agent with no entry has one member: the
   * signed-in person, who owns it.
   */
  agentMembers: Record<string, AgentMemberOutputDto[]>
  /** The pending invitations that give each agent, by agent id. */
  agentInvitations: Record<string, AgentInvitationOutputDto[]>
  /** Whether the platform emails the people invited here. */
  sendsInvitationEmails: boolean
  /** The invitations sent here, as the app asked for them, oldest first. */
  sentInvitations: InviteAgentMembersInputDto[]
  /**
   * The analytics of each agent, by agent id: what a day of the period holds. An agent with
   * no entry had no session.
   */
  agentAnalytics: Record<string, AgentAnalyticsDay[]>
  /** The periods the analytics were asked for here, oldest first. */
  analyticsRanges: AnalyticsRangeDto[]
  /** The feedback people left on each agent's replies, by agent id. */
  feedbacks: Record<string, MessageFeedbackOutputDto[]>
  /** The conversation datasets of every project, which a reply saved as a test case joins. */
  testCaseDatasets: TestCaseDatasetOutputDto[]
  /** The test cases saved here, as the app sent them, oldest first. */
  savedTestCases: CreateTestCaseInputDto[]
  /** What each agent remembers about the person in its playground, saved and proposed. */
  memories: Record<string, MemoryOutputDto[]>
  /** The agent that wrote a message, by message id, where a sub-agent wrote it itself. */
  messageAgents: Record<string, string>
  /** The changes sent here to the draft of an agent's settings, oldest first. */
  settingsUpdates: UpdateAgentSettingsInputDto[]
  /** The model catalog of every project. */
  agentModels: AgentModelsOutputDto
  /** The names agents were given here, oldest first. */
  agentRenames: string[]
  /** The agents created here, as the app asked for them, oldest first. */
  createdAgents: { name: string; type: string }[]
  /** The copies of agents asked here, oldest first. */
  duplicatedAgents: { agentId: string; name: string; source: string }[]
  /** The tags of every project's documents. */
  documentTags: DocumentTagOutputDto[]
  /** The resource libraries of every project. */
  resourceLibraries: ResourceLibraryOutputDto[]
  /** The embedding models of every project, with how far each one's embedding is. */
  embeddingModels: ProjectEmbeddingModelOutputDto[]
  /** The session categories of every project. */
  sessionCategories: { id: string; name: string }[]
  /** The MCP servers of every project. */
  mcpServers: McpServerOutputDto[]
  /** The sub-agents of each agent, by agent id: none for an agent with no entry. */
  subAgents: Record<string, SubAgentInputDto[]>
  /** How each agent is embedded, by agent id: off, with a token, for an agent with no entry. */
  embedConfigs: Record<string, EmbedConfigOutputDto>
}

/** A world's sessions before the person opened a playground. */
const noSession = () =>
  ({
    termsAcceptances: [],
    conversationSessions: {},
    messages: {},
    messageRevisions: {},
    subSessions: {},
    extractionRuns: {},
    csvExtractionRuns: {},
    extractionDocuments: {},
    extractionRunDetails: {},
    csvColumns: {},
    csvRecords: {},
    extractionRevisions: [],
    agentVersions: {},
    startedConversations: [],
    replyRevisions: [],
    messageAgents: {},
    memories: {},
    testCaseDatasets: [],
    feedbacks: {},
    agentAnalytics: {},
    analyticsRanges: [],
    agentMembers: {},
    agentInvitations: {},
    sendsInvitationEmails: false,
    sentInvitations: [],
    reviewedSessions: {},
    reviewSessionRows: {},
    openedReviews: [],
    savedTestCases: [],
    settingsUpdates: [],
    agentModels: buildAgentModels(),
    agentRenames: [],
    createdAgents: [],
    duplicatedAgents: [],
    documentTags: [],
    resourceLibraries: [],
    embeddingModels: [],
    sessionCategories: [],
    mcpServers: [],
    subAgents: {},
    embedConfigs: {},
  }) satisfies Partial<StudioWorld>

/** The greeting of the agents of the stories, which a conversation opens with. */
const GREETING = "Hello! Ask me anything about our plans."

/** A short exchange, as a playground conversation holds once the person asked something. */
function buildExchange(question: string, createdAt: number): ConversationMessageOutputDto[] {
  return [
    buildConversationMessage({ content: GREETING, createdAt }),
    buildConversationMessage({ role: "user", content: question, createdAt: createdAt + 1000 }),
    buildConversationMessage({
      content: "It depends on your plan. The **Pro** plan covers several teams.",
      createdAt: createdAt + 2000,
    }),
  ]
}

/**
 * The main case: the owner of one project, which has one agent, with playground conversations of
 * today, of this week and of long ago, one of them without a title yet.
 */
export function buildStudioWorld(): StudioWorld {
  const organization = buildMyOrganization()
  const project = buildMyProject(organization)
  const agent = buildProjectAgent(project, {
    draftRevision: { number: 3, greetingMessage: GREETING },
  })
  const sessions = [
    buildConversationSession({ title: "Pricing of the yearly plan" }),
    buildConversationSession({ title: undefined, createdAt: daysAgo(0) - 1000 }),
    buildConversationSession({ title: "Refund after a downgrade", createdAt: daysAgo(1) }),
    buildConversationSession({ title: "Discount for a large team", createdAt: daysAgo(5) }),
    buildConversationSession({ title: "First test of the greeting", createdAt: daysAgo(90) }),
  ]
  const messages = Object.fromEntries(
    sessions.map((session) => [
      session.id,
      session.title
        ? buildExchange(session.title, session.createdAt)
        : [buildConversationMessage({ content: GREETING, createdAt: session.createdAt })],
    ]),
  )
  return {
    organizations: [organization],
    projects: [project],
    agents: [agent],
    myInvitations: [],
    ...noSession(),
    // Every reply so far was written by the version in production.
    messageRevisions: Object.fromEntries(
      Object.values(messages)
        .flat()
        .filter((message) => message.role === "assistant")
        .map((message) => [message.id, 2]),
    ),
    agentVersions: {
      [agent.id]: [
        buildAgentVersion({
          revision: 3,
          isDraft: true,
          updatedAt: Date.now(),
          greetingMessage: GREETING,
        }),
        buildAgentVersion({ revision: 2, name: "Spring release", isProduction: true }),
        buildAgentVersion({ revision: 1 }),
      ],
    },
    conversationSessions: { [agent.id]: sessions },
    messages,
  }
}

/** The questions of a long conversation, each with the reply it got. */
const LONG_CONVERSATION_TURNS = [
  ["What does the Pro plan cover?", "The **Pro** plan covers several teams and priority support."],
  ["How much is it for ten people?", "Ten seats cost the price of one seat, ten times."],
  ["Is there a discount for a yearly plan?", "Yes: a yearly plan takes two months off."],
  ["Can we change plan during the year?", "You can, at any time. The change applies at once."],
  ["How do I reach support?", "Write to the support team from the help menu."],
] as const

/** The title of the conversation `buildLongConversationWorld` adds. */
export const LONG_CONVERSATION_TITLE = "Tour of the plans"

/**
 * The main case with one more conversation, of five questions and their replies: long enough for
 * the navigator that jumps to a message.
 */
export function buildLongConversationWorld(): StudioWorld {
  const world = buildStudioWorld()
  const [agent] = world.agents
  if (!agent) throw new Error("The main world has an agent")
  const session = buildConversationSession({
    title: LONG_CONVERSATION_TITLE,
    createdAt: daysAgo(0) - 2000,
  })
  const messages = LONG_CONVERSATION_TURNS.flatMap(([question, reply], turn) => [
    buildConversationMessage({
      role: "user",
      content: question,
      createdAt: session.createdAt + turn * 2000,
    }),
    buildConversationMessage({ content: reply, createdAt: session.createdAt + turn * 2000 + 1000 }),
  ])
  world.conversationSessions[agent.id] = [session, ...(world.conversationSessions[agent.id] ?? [])]
  world.messages[session.id] = messages
  return world
}

/** The title of the conversation `buildResourcesConversationWorld` adds. */
export const RESOURCES_CONVERSATION_TITLE = "Changing my plan"

/** What the reply of that conversation points to: a video, a page and an image, new ids each. */
const resourcesOfReply = () => [
  {
    id: crypto.randomUUID(),
    title: "How to change your plan",
    description: "A two-minute video that walks through the Billing tab.",
    link: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
  },
  {
    id: crypto.randomUUID(),
    title: "Pricing page",
    description: "Every plan and what it includes.",
    link: "https://example.org/pricing",
  },
  {
    id: crypto.randomUUID(),
    title: "Plan comparison chart",
    description: "The plans side by side.",
    link: "https://placehold.co/800x450.png",
  },
]

/**
 * The main case with one more conversation, whose reply points to a YouTube video, a page and an
 * image, and which the agent remembered a fact from: each opens in the side panel, a tab each.
 */
export function buildResourcesConversationWorld(): StudioWorld {
  const world = buildStudioWorld()
  const [agent] = world.agents
  if (!agent) throw new Error("The main world has an agent")
  const session = buildConversationSession({
    title: RESOURCES_CONVERSATION_TITLE,
    createdAt: daysAgo(0) - 2000,
  })
  const memory = buildMemory({ content: "Is on the Pro plan", status: "saved" })
  world.memories[agent.id] = [memory]
  world.conversationSessions[agent.id] = [session, ...(world.conversationSessions[agent.id] ?? [])]
  world.messages[session.id] = [
    buildConversationMessage({
      role: "user",
      content: "How do I change my plan?",
      createdAt: session.createdAt,
    }),
    buildConversationMessage({
      content: "Open the **Billing** tab, then pick the plan you want. The change applies at once.",
      createdAt: session.createdAt + 1000,
      toolCalls: [
        buildToolCall({
          name: TOOL_NAMES.surfaceResources,
          arguments: { resources: resourcesOfReply() },
        }),
        buildToolCall({
          name: TOOL_NAMES.saveMemory,
          result: { memories: [{ id: memory.id, content: memory.content }] },
        }),
      ],
    }),
  ]
  return world
}

/**
 * The main case, with an agent that fills a form in: its draft notes a title and a summary, and
 * its version in production a topic alone. No conversation holds a form yet.
 */
export function buildFormAgentWorld(): StudioWorld {
  const world = buildStudioWorld()
  const [agent] = world.agents
  if (!agent) throw new Error("The main world has an agent")
  world.agentVersions[agent.id] = (world.agentVersions[agent.id] ?? []).map((version) => ({
    ...version,
    fillFormEnabled: true,
    outputJsonSchema: version.isDraft
      ? {
          type: "object",
          properties: {
            title: { type: "string", description: "A short title of the request" },
            summary: { type: "string", description: "What the person asks, in one sentence" },
          },
          propertyOrdering: ["title", "summary"],
        }
      : { type: "object", properties: { topic: { type: "string" } } },
  }))
  return world
}

/**
 * The owner of a project whose playground asks the variables of an agent: the draft of its one
 * agent declares two, one of them with a default, and its saved version declares none.
 */
export function buildPromptVariablesWorld(): StudioWorld {
  const organization = buildMyOrganization()
  const project = buildMyProject(organization, {
    featureFlags: [PROMPT_VARIABLES_FEATURE_FLAG],
    permissions: [PROJECT_READ_PERMISSION, STUDIO_UI_READ_PERMISSION],
  })
  const agent = buildProjectAgent(project)
  return {
    organizations: [organization],
    projects: [project],
    agents: [agent],
    myInvitations: [],
    ...noSession(),
    agentVersions: {
      [agent.id]: [
        buildAgentVersion({
          revision: 2,
          isDraft: true,
          updatedAt: Date.now(),
          instructions: "You help {{customer_name}}, who is on the {{plan}} plan.",
          variables: { plan: "Pro" },
        }),
        buildAgentVersion({ revision: 1, name: "First release", isProduction: true }),
      ],
    },
  }
}

/**
 * The owner of an agent whose versions let each conversation search the documents of one of its
 * tags: the draft offers Pricing and Support, with the default of the name given, and the version
 * in production offers Pricing alone, with no default.
 */
export function buildDocumentTagFilterWorld(
  defaultTagName: "Pricing" | "Support" | null = null,
): StudioWorld {
  const world = buildPromptVariablesWorld()
  const pricing = { id: crypto.randomUUID(), name: "Pricing" }
  const support = { id: crypto.randomUUID(), name: "Support" }
  world.documentTags = [pricing, support]
  const defaultTagId = world.documentTags.find((tag) => tag.name === defaultTagName)?.id ?? null
  for (const version of Object.values(world.agentVersions).flat()) {
    version.instructions = "You answer the customer's questions."
    version.variables = {}
    version.documentsRagMode = "tags"
    version.documentTagIds = [pricing.id, support.id]
    version.documentTagFilter = version.isDraft
      ? { tagIds: [pricing.id, support.id], defaultTagId }
      : { tagIds: [pricing.id], defaultTagId: null }
  }
  return world
}

/**
 * The world of every feature the settings follow, where the main agent searches its Pricing and
 * Support documents and lets each conversation pick one, Pricing by default.
 */
export function buildDocumentTagFilterSettingsWorld(): StudioWorld {
  const world = buildAgentSettingsWorld()
  const agent = world.agents.find((candidate) => candidate.name === "Helpful Assistant")
  const tags = world.documentTags.filter((tag) => tag.name === "Pricing" || tag.name === "Support")
  const tagIds = tags.map((tag) => tag.id)
  const defaultTagId = tags.find((tag) => tag.name === "Pricing")?.id ?? null
  for (const version of agent ? (world.agentVersions[agent.id] ?? []) : []) {
    version.documentsRagMode = "tags"
    version.documentTagIds = tagIds
    version.documentTagFilter = { tagIds, defaultTagId }
  }
  return world
}

/**
 * The owner of a project with every feature an agent's settings follow, so the panel shows each
 * of its tabs: a conversation agent with a form to fill, a category in use and one MCP server
 * on, two other conversation agents it can call, one of them already, and an extraction agent
 * with its output.
 */
export function buildAgentSettingsWorld(): StudioWorld {
  const organization = buildMyOrganization()
  const project = buildMyProject(organization, {
    permissions: [
      PROJECT_READ_PERMISSION,
      STUDIO_UI_READ_PERMISSION,
      AGENT_CREATE_PERMISSION,
      DOCUMENT_READ_PERMISSION,
      DOCUMENT_UPDATE_PERMISSION,
    ],
    featureFlags: [
      PROMPT_VARIABLES_FEATURE_FLAG,
      PRIORITY_CALLS_FEATURE_FLAG,
      EMBEDDING_MODELS_FEATURE_FLAG,
      AGENT_MEMORY_FEATURE_FLAG,
      AGENT_MCP_FEATURE_FLAG,
      AGENT_ORCHESTRATION_FEATURE_FLAG,
      AGENT_EMBED_FEATURE_FLAG,
      PROJECT_ANALYTICS_FEATURE_FLAG,
    ],
  })
  const assistant = buildProjectAgent(project)
  const writer = buildProjectAgent(project, { name: "Writing Helper" })
  const advisor = buildProjectAgent(project, { name: "Plan Advisor" })
  const reader = buildProjectAgent(project, { name: "Document Reader", type: "extraction" })
  const documentTags = [
    { id: crypto.randomUUID(), name: "Pricing", description: "Plans, prices and discounts" },
    { id: crypto.randomUUID(), name: "Product" },
    { id: crypto.randomUUID(), name: "Support" },
  ]
  const resourceLibraries = [
    { id: crypto.randomUUID(), title: "Help center articles" },
    { id: crypto.randomUUID(), title: "Product guides" },
  ]
  const sessionCategories = [
    { id: crypto.randomUUID(), name: "Pricing" },
    { id: crypto.randomUUID(), name: "Product" },
    { id: crypto.randomUUID(), name: "Support" },
  ]
  const mcpServers = [
    {
      id: crypto.randomUUID(),
      name: "Ticket tracker",
      url: "https://tickets.example.org/mcp",
      isBuiltIn: false,
      authStatus: "apiKey" as const,
    },
    {
      id: crypto.randomUUID(),
      name: "PDF export",
      url: "https://pdf.example.org/mcp",
      isBuiltIn: true,
      authStatus: "none" as const,
    },
  ]
  const [pricingCategory] = sessionCategories
  const serversOf = (enabledName?: string) =>
    mcpServers.map((server) => ({
      id: server.id,
      name: server.name,
      enabled: server.name === enabledName,
    }))
  return {
    organizations: [organization],
    projects: [project],
    agents: [assistant, writer, advisor, reader],
    myInvitations: [],
    ...noSession(),
    documentTags,
    resourceLibraries,
    embeddingModels: [
      buildEmbeddingModel({ modelName: "embedding-small", isDefault: true }),
      buildEmbeddingModel({ modelName: "embedding-large" }),
      buildEmbeddingModel({
        modelName: "embedding-next",
        status: "processing",
        processedChunks: 40,
      }),
    ],
    sessionCategories,
    mcpServers,
    subAgents: {
      [assistant.id]: [
        {
          childAgentId: writer.id,
          toolName: "writing_helper",
          description: "Ask it to rewrite a text in a clear style.",
          enabled: true,
          mode: "relay",
        },
      ],
    },
    embedConfigs: {
      [assistant.id]: {
        embedToken: "embed-token-helpful-assistant",
        isEnabled: true,
        integrationMode: "widget",
        allowedOrigins: [],
        isPublicPageEnabled: false,
        title: null,
        logoUrl: null,
        primaryColor: null,
        bannerText: null,
      },
    },
    agentVersions: {
      [assistant.id]: [
        buildAgentVersion({
          revision: 2,
          isDraft: true,
          updatedAt: Date.now(),
          fillFormEnabled: true,
          outputJsonSchema: {
            type: "object",
            properties: {
              title: { type: "string", description: "A short title of the request" },
              summary: { type: "string", description: "What the person asks, in one sentence" },
            },
            required: ["title"],
            propertyOrdering: ["title", "summary"],
          },
          projectAgentSessionCategoryIds: pricingCategory ? [pricingCategory.id] : [],
          usedProjectAgentSessionCategoryIds: pricingCategory ? [pricingCategory.id] : [],
          mcpServers: serversOf("Ticket tracker"),
        }),
        buildAgentVersion({ revision: 1, name: "First release", isProduction: true }),
      ],
      [reader.id]: [
        buildAgentVersion({
          revision: 1,
          isDraft: true,
          updatedAt: Date.now(),
          instructions: "Read the document and return its title and its summary.",
          outputJsonSchema: {
            type: "object",
            properties: {
              title: { type: "string", description: "The title of the document" },
              summary: { type: "string" },
            },
            required: ["title"],
          },
          mcpServers: serversOf(),
        }),
      ],
    },
  }
}

/**
 * The world of `buildAgentSettingsWorld`, whose agent greets in two more page languages than its
 * own greeting: English and Spanish.
 */
export function buildGreetingsByLanguageWorld(): StudioWorld {
  const world = buildAgentSettingsWorld()
  const assistant = world.agents.find((agent) => agent.name === "Helpful Assistant")
  if (!assistant) throw new Error("The settings world has no Helpful Assistant")
  const versions = world.agentVersions[assistant.id] ?? []
  world.agentVersions[assistant.id] = versions.map((version) =>
    version.isDraft
      ? {
          ...version,
          greetingMessage: "Bonjour ! Je réponds à vos questions sur nos offres.",
          greetingMessagesByLocale: {
            en: "Hello! I answer your questions about our plans.",
            es: "¡Hola! Respondo a sus preguntas sobre nuestras ofertas.",
          },
        }
      : version,
  )
  return world
}

/** The main person before their first playground session with the agent. */
export function buildNoSessionWorld(): StudioWorld {
  const world = buildStudioWorld()
  return { ...world, ...noSession(), agentVersions: world.agentVersions }
}

/**
 * The main person's agent before its first saved version: a draft alone, and nothing in
 * production, which the band of its playground says.
 */
export function buildNeverSavedAgentWorld(): StudioWorld {
  const world = buildNoSessionWorld()
  const [agent] = world.agents
  if (!agent) throw new Error("The main world has an agent")
  agent.draftRevision = { number: 1, greetingMessage: GREETING }
  world.agentVersions[agent.id] = [
    buildAgentVersion({
      revision: 1,
      isDraft: true,
      updatedAt: Date.now(),
      greetingMessage: GREETING,
    }),
  ]
  return world
}

/**
 * The owner of a project whose one agent extracts fields, with playground extractions: one under
 * way, one that failed, one done and one whose document has no name.
 */
export function buildExtractionSessionsWorld(): StudioWorld {
  const organization = buildMyOrganization()
  const project = buildMyProject(organization)
  const agent = buildProjectAgent(project, { name: "Document Reader", type: "extraction" })
  const runs = [
    buildExtractionRun({ documentFileName: "contract.pdf", status: "pending" }),
    buildExtractionRun({
      documentFileName: "scan.pdf",
      status: "failed",
      createdAt: daysAgo(0) - 1000,
    }),
    buildExtractionRun({ documentFileName: "invoice.pdf", createdAt: daysAgo(1) }),
    buildExtractionRun({ documentFileName: null, createdAt: daysAgo(12) }),
  ]
  return {
    organizations: [organization],
    projects: [project],
    agents: [agent],
    myInvitations: [],
    ...noSession(),
    extractionRuns: { [agent.id]: runs },
    // Each run opens on its page, with what the agent read.
    extractionRunDetails: Object.fromEntries(
      runs.map((run) => [run.id, buildExtractionRunDetail(run)]),
    ),
  }
}

/** The main person, with two invitations to answer: one to an agent, one to another project. */
export function buildPendingInvitationsWorld(): StudioWorld {
  return {
    ...buildStudioWorld(),
    myInvitations: [
      buildInvitation({ invitedAt: daysAgo(0) }),
      buildInvitation({
        organizationName: "Operations",
        projectName: "Onboarding",
        targetType: "project",
        targetName: "Onboarding",
        role: "member",
        invitedAt: daysAgo(2),
      }),
    ],
  }
}

/**
 * The owner of two projects in two organizations, with agents of both types, and a project they
 * only read, whose agents stay out of the switcher.
 */
export function buildSeveralProjectsWorld(): StudioWorld {
  // An admin of Product, who creates projects there, and a member of Operations.
  const product = buildMyOrganization({
    name: "Product",
    permissions: [PROJECT_CREATE_PERMISSION],
  })
  const operations = buildMyOrganization({ name: "Operations" })
  const pricing = buildMyProject(product, { name: "Pricing" })
  const onboarding = buildMyProject(operations, { name: "Onboarding" })
  const readOnly = buildMyProject(operations, {
    name: "Help desk",
    permissions: [PROJECT_READ_PERMISSION],
  })
  return {
    organizations: [product, operations],
    projects: [pricing, onboarding, readOnly],
    agents: [
      buildProjectAgent(pricing, { name: "Helpful Assistant" }),
      buildProjectAgent(pricing, { name: "Document Reader", type: "extraction" }),
      buildProjectAgent(onboarding, { name: "Writing Helper" }),
      buildProjectAgent(readOnly, { name: "Support Assistant" }),
    ],
    myInvitations: [],
    ...noSession(),
  }
}

/** A world of projects with their agents, each project in its organization, with no session. */
function buildProjectsWorld(
  organizations: MyOrganizationOutputDto[],
  agentsByProject: [MyOrganizationOutputDto, string, string[]][],
): StudioWorld {
  const projects = agentsByProject.map(([organization, name]) =>
    buildMyProject(organization, { name }),
  )
  return {
    organizations,
    projects,
    agents: agentsByProject.flatMap(([, , agentNames], index) => {
      const project = projects[index]
      if (!project) return []
      return agentNames.map((name) =>
        buildProjectAgent(project, {
          name,
          type: name.endsWith("Reader") ? "extraction" : "conversation",
        }),
      )
    }),
    myInvitations: [],
    ...noSession(),
  }
}

/**
 * The owner of many projects in three organizations, each with several agents: the case the
 * list of agents and the command center must stay easy to read in.
 */
export function buildManyAgentsWorld(): StudioWorld {
  const product = buildMyOrganization({ name: "Product" })
  const operations = buildMyOrganization({ name: "Operations" })
  const support = buildMyOrganization({ name: "Support" })
  return buildProjectsWorld(
    [product, operations, support],
    [
      [product, "Pricing", ["Helpful Assistant", "Plan Advisor", "Quote Reader"]],
      [product, "Product tour", ["Feature Guide", "Release Notes Writer"]],
      [
        operations,
        "Onboarding",
        ["Writing Helper", "Welcome Assistant", "Form Reader", "Checklist Guide"],
      ],
      [operations, "Billing", ["Invoice Reader", "Billing Assistant"]],
      [support, "Help center", ["Support Assistant", "Article Writer", "Ticket Reader"]],
      [support, "Feedback", ["Survey Reader", "Summary Writer"]],
    ],
  )
}

/**
 * The owner of one project with more agents than the device remembers: the command center has
 * no tab, and heads its list with the agents opened last.
 */
export function buildOneProjectManyAgentsWorld(): StudioWorld {
  const organization = buildMyOrganization({ name: "Product" })
  return buildProjectsWorld(
    [organization],
    [
      [
        organization,
        "Pricing",
        [
          "Helpful Assistant",
          "Plan Advisor",
          "Quote Reader",
          "Feature Guide",
          "Release Notes Writer",
          "Invoice Reader",
          "Billing Assistant",
        ],
      ],
    ],
  )
}

/**
 * The owner of ten projects of one organization, one of them with no agent yet: the case the
 * tabs of the command center must hold, one tab per project.
 */
export function buildTenProjectsWorld(): StudioWorld {
  const organization = buildMyOrganization({
    name: "Product",
    permissions: [PROJECT_CREATE_PERMISSION],
  })
  const agentsByProject: [string, string[]][] = [
    ["Pricing", ["Helpful Assistant", "Plan Advisor", "Quote Reader"]],
    ["Product tour", ["Feature Guide", "Release Notes Writer"]],
    ["Onboarding", ["Writing Helper", "Welcome Assistant", "Form Reader", "Checklist Guide"]],
    ["Billing", ["Invoice Reader", "Billing Assistant"]],
    ["Help center", ["Support Assistant", "Article Writer", "Ticket Reader"]],
    ["Feedback", ["Survey Reader", "Summary Writer"]],
    ["Partner portal", ["Partner Guide"]],
    ["Internal knowledge base", ["Knowledge Assistant", "Policy Reader"]],
    ["Events", ["Agenda Writer"]],
    ["Research", []],
  ]
  return buildProjectsWorld(
    [organization],
    agentsByProject.map(([name, agentNames]) => [organization, name, agentNames]),
  )
}

/** The owner of a project that has no agent yet. */
export function buildNoAgentWorld(): StudioWorld {
  const organization = buildMyOrganization()
  return {
    organizations: [organization],
    projects: [buildMyProject(organization)],
    agents: [],
    myInvitations: [],
    ...noSession(),
  }
}

/**
 * The main person with one more project, which has no agent yet: its page offers to create its
 * first one, and the command center lists it after the agents.
 */
export function buildEmptyProjectWorld(): StudioWorld {
  const world = buildStudioWorld()
  const [organization] = world.organizations
  if (!organization) throw new Error("The main world has an organization")
  world.projects.push(buildMyProject(organization, { name: "Onboarding" }))
  return world
}

/** The main person before they accepted the current terms, which come before any page. */
export function buildTermsToAcceptWorld(): StudioWorld {
  return { ...buildStudioWorld(), me: buildMe({ termsAccepted: false }) }
}

/** A person the app holds nothing for: they only read their one project. */
export function buildNoStudioAccessWorld(): StudioWorld {
  const organization = buildMyOrganization()
  const project = buildMyProject(organization, {
    name: "Support",
    permissions: [PROJECT_READ_PERMISSION],
  })
  return {
    organizations: [organization],
    projects: [project],
    agents: [buildProjectAgent(project)],
    myInvitations: [],
    ...noSession(),
  }
}

/** An embedding model of a project: ready, with every chunk embedded, unless told otherwise. */
export function buildEmbeddingModel(
  overrides: Partial<ProjectEmbeddingModelOutputDto> = {},
): ProjectEmbeddingModelOutputDto {
  return projectEmbeddingModelOutputSchema.parse({
    id: crypto.randomUUID(),
    modelName: "embedding-small",
    status: "completed",
    totalChunks: 120,
    processedChunks: 120,
    error: null,
    isDefault: false,
    ...overrides,
  })
}

/** A day some days ago, as the analytics name it: a UTC date such as `2026-11-03`. */
const analyticsDayAgo = (days: number): string => new Date(daysAgo(days)).toISOString().slice(0, 10)

/**
 * The world of the pages about an agent, beside its playground: the project with every feature,
 * whose first agent has a month of analytics with categories, members and pending invitations,
 * feedback on its replies and a session to review, for a person granted its safety review.
 */
export function buildAgentPagesWorld(): StudioWorld {
  const world = buildAgentSettingsWorld()
  const [assistant, writer] = world.agents
  if (!assistant || !writer) return world
  const me = buildMe({ conversationReviewAgentIds: [assistant.id] })
  const reviewedSessionId = crypto.randomUUID()
  const priceReport = buildMessageFeedback({ userId: me.user.id })
  return {
    ...world,
    me,
    agentAnalytics: {
      // A month of conversations, busier on some days, with a few sessions left without a question.
      [assistant.id]: Array.from({ length: 30 }, (_, index) => {
        const conversations = 6 + ((index * 7) % 11) + (index % 7 === 2 ? 9 : 0)
        const pricing = Math.round(conversations * 0.45)
        const support = Math.round(conversations * 0.25)
        return {
          date: analyticsDayAgo(index),
          conversations,
          averageQuestions: 2 + ((index * 3) % 5) / 2,
          emptySessions: index % 4 === 0 ? 2 : 0,
          categories: { Pricing: pricing, Support: support, Product: index % 3 === 0 ? 2 : 0 },
          uncategorized: Math.max(0, conversations - pricing - support - 2),
        }
      }),
    },
    agentMembers: {
      [assistant.id]: [
        buildAgentMember({
          userId: me.user.id,
          userName: me.user.name,
          userEmail: me.user.email,
          roles: [AGENT_ROLES.owner],
          createdAt: daysAgo(200),
        }),
        buildAgentMember({ roles: [AGENT_ROLES.admin, AGENT_ROLES.member] }),
        // Another owner: their owner role is locked, where the other roles are removed one by one.
        buildAgentMember({
          userName: "Jo Owner",
          userEmail: "jo@example.org",
          roles: [AGENT_ROLES.owner, AGENT_ROLES.admin],
          createdAt: daysAgo(180),
        }),
        buildAgentMember({
          userName: "Robin Reader",
          userEmail: "robin@example.org",
          createdAt: daysAgo(12),
        }),
        buildAgentMember({
          userName: null,
          userEmail: "newcomer@example.org",
          userHasSignedIn: false,
          createdAt: daysAgo(2),
        }),
      ],
    },
    agentInvitations: {
      [assistant.id]: [
        buildAgentInvitation({ invitedEmail: "taylor@example.org" }),
        buildAgentInvitation({
          targetType: "project",
          invitedEmail: "jordan@example.org",
          role: "member",
          invitedAt: daysAgo(3),
          agents: [
            { id: assistant.id, name: assistant.name },
            { id: writer.id, name: writer.name },
          ],
        }),
      ],
    },
    feedbacks: {
      [assistant.id]: [
        priceReport,
        // Two people spoke of the same reply: it shows once, with what each said.
        buildMessageFeedback({
          agentMessageId: priceReport.agentMessageId,
          agentSessionId: priceReport.agentSessionId,
          rating: "positive",
          content: "",
          createdAt: daysAgo(2),
        }),
        buildMessageFeedback({
          rating: "positive",
          content: "",
          agentMessageContent: "You can change plan at any time, from your account page.",
          createdAt: daysAgo(4),
        }),
        // A long reply shows its start, and the rest when asked.
        buildMessageFeedback({
          content: "Too long: the answer is in the last line.",
          agentMessageContent: [
            "Here is how the plans compare.",
            "- **Starter**: one team, the shared library, support by email.",
            "- **Pro**: several teams, the library of each team, support in a day.",
            "- **Enterprise**: single sign-on, a contact of your own, support in an hour.",
            "A plan changes at the end of the month it is asked in. The seats added in the month are counted from the day they are added.",
            "A team that goes over its seats is not blocked: the seats over are added to the next invoice.",
            "To answer your question: yes, the Pro plan covers several teams.",
          ].join("\n\n"),
          createdAt: daysAgo(6),
        }),
      ],
    },
    reviewedSessions: {
      [reviewedSessionId]: {
        sessionId: reviewedSessionId,
        kind: "conversation",
        type: "live",
        title: "Question about a refund",
        isSubSession: false,
        isPurged: false,
        createdAt: daysAgo(1),
        messages: [
          {
            id: crypto.randomUUID(),
            role: "user",
            content: "Can I get a refund after a downgrade?",
            toolNames: [],
            createdAt: daysAgo(1),
          },
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: "Yes, within **30 days** of the change.",
            toolNames: ["lookup_knowledge_base"],
            createdAt: daysAgo(1) + 4000,
          },
        ],
      },
    },
    reviewSessionRows: {
      [world.sessionCategories[0]?.id ?? "uncategorized"]: [
        {
          sessionId: reviewedSessionId,
          kind: "conversation",
          conversationType: "live",
          isSubSession: false,
          createdAt: daysAgo(1),
        },
      ],
    },
  }
}

/**
 * An extraction history mixing documents and CSV files: a report read, notes being read, a scan
 * that failed, and a CSV file of articles run row by row. A contract waits for its first run.
 */
function addExtractionHistory(world: StudioWorld, agent: ProjectAgentOutputDto): void {
  const report = buildExtractionDocument({ createdAt: daysAgo(0) })
  const notes = buildExtractionDocument({
    fileName: "meeting-notes.md",
    mimeType: "text/markdown",
    size: 18_000,
    language: "fr",
    content: "# Réunion d'équipe\n\n- Lancer la recherche plus rapide\n- Revoir les exports",
    createdAt: daysAgo(0),
  })
  const scan = buildExtractionDocument({
    fileName: "scanned-manual.pdf",
    size: 24_500_000,
    content: null,
    createdAt: daysAgo(2),
  })
  const articles = buildExtractionDocument({
    fileName: "articles.csv",
    mimeType: "text/csv",
    size: 64_000,
    content: null,
    createdAt: daysAgo(1),
  })
  const contract = buildExtractionDocument({
    fileName: "contract.pdf",
    content: null,
    createdAt: daysAgo(6),
    updatedAt: daysAgo(6),
  })
  world.extractionDocuments[agent.id] = [report, notes, articles, scan, contract]

  const runOf = (document: ExtractionDocumentOutputDto, status: "success" | "pending" | "failed") =>
    buildExtractionRun({
      documentId: document.id,
      documentFileName: document.fileName ?? null,
      status,
      createdAt: document.createdAt,
    })
  const runs = [runOf(report, "success"), runOf(notes, "pending"), runOf(scan, "failed")]
  world.extractionRuns[agent.id] = runs
  for (const run of runs) world.extractionRunDetails[run.id] = buildExtractionRunDetail(run)

  const columns = buildCsvFileColumns()
  world.csvColumns[articles.id] = columns
  // The sixth row failed.
  const records = buildCsvRecords(columns, 24, "success").map((record) =>
    record.rowIndex === 5
      ? buildCsvRecord({
          ...record,
          status: "error",
          agentRawOutput: null,
          errorDetails: "The model did not answer in time.",
        })
      : record,
  )
  const csvRun = buildCsvExtractionRun({
    csvDocumentId: articles.id,
    columnSchema: columnSchemaOf(columns),
    status: "completed",
    summary: { total: 24, processed: 24, errors: 1, running: 0 },
    csvExportDocumentId: crypto.randomUUID(),
    createdAt: articles.createdAt,
    updatedAt: articles.createdAt + 95_000,
  })
  world.csvExtractionRuns[agent.id] = [csvRun]
  world.csvRecords[csvRun.id] = records
}

/** A single extraction agent. */
export function buildExtractionAgentWorld(): StudioWorld {
  const world: StudioWorld = {
    organizations: [],
    projects: [],
    agents: [],
    myInvitations: [],
    ...noSession(),
  }
  const product = buildMyOrganization({ name: "Product" })
  const support = buildMyProject(product, { name: "Support" })
  const reader = buildProjectAgent(support, { name: "Document Reader", type: "extraction" })
  world.organizations = [product]
  world.projects = [support]
  world.agents = [reader]
  addExtractionHistory(world, reader)
  return world
}

/** The rows a CSV run did before the page of `buildCsvRunInProgressWorld` opens. */
const ROWS_DONE_IN_PROGRESS = 9

/** A single extraction agent whose run of `articles.csv` still goes on: nine rows of 24 are done. */
export function buildCsvRunInProgressWorld(): StudioWorld {
  const world = buildExtractionAgentWorld()
  for (const run of Object.values(world.csvExtractionRuns).flat()) {
    const records = world.csvRecords[run.id] ?? []
    for (const record of records) {
      if (record.rowIndex < ROWS_DONE_IN_PROGRESS) continue
      record.status = "running"
      record.agentRawOutput = null
    }
    const errors = records.filter((record) => record.status === "error").length
    run.status = "running"
    run.csvExportDocumentId = null
    run.summary = {
      total: records.length,
      processed: ROWS_DONE_IN_PROGRESS,
      errors,
      running: records.length - ROWS_DONE_IN_PROGRESS,
    }
  }
  return world
}

/**
 * A single extraction agent, with two more CSV files that hold no data row: `header-only.csv` has
 * its header line, and `empty.csv` has no header, so no column.
 */
export function buildCsvFilesWithoutRowsWorld(): StudioWorld {
  const world = buildExtractionAgentWorld()
  const [reader] = world.agents
  if (!reader) return world
  const csvFile = (fileName: string, size: number) =>
    buildExtractionDocument({ fileName, mimeType: "text/csv", size, content: null })
  const headerOnly = csvFile("header-only.csv", 28)
  const empty = csvFile("empty.csv", 2)
  world.extractionDocuments[reader.id] = [
    headerOnly,
    empty,
    ...(world.extractionDocuments[reader.id] ?? []),
  ]
  world.csvColumns[headerOnly.id] = buildCsvFileColumns().map((column) => ({
    ...column,
    values: [],
  }))
  world.csvColumns[empty.id] = []
  return world
}
