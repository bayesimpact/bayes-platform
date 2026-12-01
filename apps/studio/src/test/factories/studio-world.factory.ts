import type {
  AgentInvitationOutputDto,
  AgentMemberOutputDto,
  AgentModelsOutputDto,
  AgentVersionOutputDto,
  AnalyticsRangeDto,
  ConversationMessageOutputDto,
  ConversationSessionOutputDto,
  CreateConversationInputDto,
  CreateTestCaseInputDto,
  DocumentTagOutputDto,
  EmbedConfigOutputDto,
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
  DOCUMENT_UPDATE_PERMISSION,
  EMBEDDING_MODELS_FEATURE_FLAG,
  PRIORITY_CALLS_FEATURE_FLAG,
  PROJECT_ANALYTICS_FEATURE_FLAG,
  PROJECT_READ_PERMISSION,
  PROMPT_VARIABLES_FEATURE_FLAG,
  projectEmbeddingModelOutputSchema,
  STUDIO_UI_READ_PERMISSION,
} from "@bayes-platform/studio-contracts"
import { buildMe } from "./account.factory"
import { AGENT_ROLES, buildAgentInvitation, buildAgentMember } from "./agent-members.factory"
import {
  buildConversationMessage,
  buildConversationSession,
  buildExtractionRun,
} from "./agent-sessions.factory"
import { buildAgentModels, buildAgentVersion, buildProjectAgent } from "./agents.factory"
import { buildMessageFeedback } from "./feedback.factory"
import { buildInvitation, daysAgo } from "./invitations.factory"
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
  /** The person's playground conversations, by agent id: none for an agent with no entry. */
  conversationSessions: Record<string, ConversationSessionOutputDto[]>
  /** The messages of each playground conversation, by session id, oldest first. */
  messages: Record<string, ConversationMessageOutputDto[]>
  /** The settings revision that wrote a reply, by message id: none for a message with no entry. */
  messageRevisions: Record<string, number>
  /** The person's playground extractions, by agent id: none for an agent with no entry. */
  extractionRuns: Record<string, ExtractionRunOutputDto[]>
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
    conversationSessions: {},
    messages: {},
    messageRevisions: {},
    extractionRuns: {},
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
        isEnabled: false,
        allowedOrigins: [],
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

/** The main person before their first playground session with the agent. */
export function buildNoSessionWorld(): StudioWorld {
  const world = buildStudioWorld()
  return { ...world, ...noSession(), agentVersions: world.agentVersions }
}

/**
 * The owner of a project whose one agent extracts fields, with playground extractions: one under
 * way, one that failed, one done and one whose document has no name.
 */
export function buildExtractionSessionsWorld(): StudioWorld {
  const organization = buildMyOrganization()
  const project = buildMyProject(organization)
  const agent = buildProjectAgent(project, { name: "Document Reader", type: "extraction" })
  return {
    organizations: [organization],
    projects: [project],
    agents: [agent],
    myInvitations: [],
    ...noSession(),
    extractionRuns: {
      [agent.id]: [
        buildExtractionRun({ documentFileName: "contract.pdf", status: "pending" }),
        buildExtractionRun({
          documentFileName: "scan.pdf",
          status: "failed",
          createdAt: daysAgo(0) - 1000,
        }),
        buildExtractionRun({ documentFileName: "invoice.pdf", createdAt: daysAgo(1) }),
        buildExtractionRun({ documentFileName: null, createdAt: daysAgo(12) }),
      ],
    },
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
  const product = buildMyOrganization({ name: "Product" })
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

/**
 * The owner of many projects in three organizations, each with several agents: the case the
 * list of agents and the command center must stay easy to read in.
 */
export function buildManyAgentsWorld(): StudioWorld {
  const product = buildMyOrganization({ name: "Product" })
  const operations = buildMyOrganization({ name: "Operations" })
  const support = buildMyOrganization({ name: "Support" })
  const agentsByProject: [MyOrganizationOutputDto, string, string[]][] = [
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
  ]
  const projects = agentsByProject.map(([organization, name]) =>
    buildMyProject(organization, { name }),
  )
  return {
    organizations: [product, operations, support],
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
        buildMessageFeedback({ userId: me.user.id }),
        buildMessageFeedback({
          rating: "positive",
          content: "",
          agentMessageContent: "You can change plan at any time, from your account page.",
          createdAt: daysAgo(4),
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
