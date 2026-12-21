import type {
  AgentVersionOutputDto,
  MemoryOutputDto,
  MeOutputDto,
  ProjectAgentOutputDto,
} from "@bayes-platform/studio-contracts"
import {
  AGENT_PATH,
  conversationMessageOutputSchema,
  conversationParamsSchema,
  defineSchemaRoute,
  PROJECT_CREATE_PERMISSION,
  StudioAccountRoutes,
  StudioAgentMembersRoutes,
  StudioAgentSessionsRoutes,
  StudioAgentSettingsRoutes,
  StudioAgentsRoutes,
  StudioAnalyticsRoutes,
  StudioConversationsRoutes,
  StudioDocumentsRoutes,
  StudioFeedbackRoutes,
  StudioMemoriesRoutes,
  StudioMyInvitationsRoutes,
  StudioOrganizationsRoutes,
  StudioProjectsRoutes,
  StudioSafetyReviewRoutes,
  StudioTestCasesRoutes,
} from "@bayes-platform/studio-contracts"
import { HttpResponse, http } from "msw"
import { z } from "zod"
import { buildMe } from "../factories/account.factory"
import {
  AGENT_ROLES,
  ASSIGNABLE_AGENT_ROLES,
  buildAgentInvitation,
  buildAgentMember,
} from "../factories/agent-members.factory"
import {
  buildConversationMessage,
  buildConversationSession,
} from "../factories/agent-sessions.factory"
import { buildAgentVersion, buildProjectAgent } from "../factories/agents.factory"
import { buildMyProject } from "../factories/projects.factory"
import {
  buildEmbeddingModel,
  buildStudioWorld,
  type StudioWorld,
} from "../factories/studio-world.factory"
import { extractionHandlers } from "./extraction-handlers"
import { apiError, type MockStreamFrame, mockRoute, mockStreamRoute } from "./mock-route"

/**
 * The messages of a conversation as the API answers them: the chat's fields and the revision
 * the app reads on its own (`getMessages` and `getMessageRevisions`, one path).
 */
const messagesWithRevisionRoute = defineSchemaRoute({
  method: "post",
  path: `${AGENT_PATH}/agent-sessions/playground/:agentSessionId/messages`,
  params: conversationParamsSchema,
  response: z.array(
    conversationMessageOutputSchema.extend({
      agentRevision: z.number().optional(),
      agentId: z.string().optional(),
    }),
  ),
})

type ReplyFrame = MockStreamFrame<typeof StudioConversationsRoutes.streamReplyAtRevision>

/** Where the mocked storage takes the attachments, outside the API. */
const ATTACHMENT_STORAGE_ORIGIN = "https://storage.example.org"

/** The words of a reply, two by two, as the chunks of its stream. */
function chunksOf(text: string): string[] {
  const words = text.split(" ")
  const chunks: string[] = []
  for (let index = 0; index < words.length; index += 2) {
    chunks.push(`${index > 0 ? " " : ""}${words.slice(index, index + 2).join(" ")}`)
  }
  return chunks
}

/**
 * An agent as the API lists it: with the revisions its versions make, unless the world gave it
 * its own. The draft, the newest saved version and the one in production each say their number
 * and their greeting.
 */
function withRevisions(world: StudioWorld, agent: ProjectAgentOutputDto): ProjectAgentOutputDto {
  const versions = world.agentVersions[agent.id] ?? []
  const summaryOf = (version: AgentVersionOutputDto | undefined) =>
    version
      ? {
          number: version.revision,
          name: version.name,
          description: version.description,
          greetingMessage: version.greetingMessage ?? undefined,
        }
      : undefined
  return {
    ...agent,
    draftRevision: agent.draftRevision ?? summaryOf(versions.find((version) => version.isDraft)),
    latestSavedRevision:
      agent.latestSavedRevision ?? summaryOf(versions.find((version) => !version.isDraft)),
    currentRevision:
      agent.currentRevision ?? summaryOf(versions.find((version) => version.isProduction)),
  }
}

/** The routes that read a world, for the signed-in person: projects, agents and invitations. */
export function worldHandlers(world: StudioWorld, me = world.me ?? buildMe()) {
  return [
    mockRoute(StudioAccountRoutes.getMe, () => me),
    mockRoute(StudioAccountRoutes.acceptTerms, ({ payload }) => {
      world.termsAcceptances.push(payload)
      me.user.termsAccepted = true
      return { success: true }
    }),
    mockRoute(StudioProjectsRoutes.getAllMine, () => world.projects),
    mockRoute(StudioOrganizationsRoutes.getAllMine, () => world.organizations),
    mockRoute(StudioProjectsRoutes.createOne, ({ params, payload }) => {
      const organization = world.organizations.find(
        (candidate) => candidate.id === params.organizationId,
      )
      // As the API does: only who may create projects in the organization, who then owns it.
      if (!organization?.permissions.includes(PROJECT_CREATE_PERMISSION)) return apiError(403)
      const created = buildMyProject(organization, { name: payload.name })
      world.projects.push(created)
      return created
    }),
    mockRoute(StudioAgentsRoutes.getAllOfProject, ({ params }) =>
      world.agents
        .filter((agent) => agent.projectId === params.projectId)
        .map((agent) => withRevisions(world, agent)),
    ),
    mockRoute(StudioAgentsRoutes.createOne, ({ params, payload }) => {
      // As the API does: a form is a conversation agent, and a new agent starts as a draft.
      const created = buildProjectAgent(
        { id: params.projectId },
        { name: payload.name, type: payload.type === "extraction" ? "extraction" : "conversation" },
      )
      world.agents.push(created)
      world.agentVersions[created.id] = [
        buildAgentVersion({ isDraft: true, fillFormEnabled: payload.type === "form" }),
      ]
      world.createdAgents.push(payload)
      return withRevisions(world, created)
    }),
    mockRoute(StudioAgentsRoutes.duplicateOne, ({ params, payload }) => {
      const source = world.agents.find((candidate) => candidate.id === params.agentId)
      if (!source) return apiError(404)
      const copy = buildProjectAgent(
        { id: source.projectId },
        { name: payload.name, type: source.type },
      )
      world.agents.push(copy)
      world.agentVersions[copy.id] = [buildAgentVersion({ isDraft: true })]
      world.duplicatedAgents.push({ agentId: source.id, ...payload })
      return withRevisions(world, copy)
    }),
    mockRoute(StudioAgentsRoutes.deleteOne, ({ params }) => {
      world.agents = world.agents.filter((candidate) => candidate.id !== params.agentId)
      return { success: true }
    }),
    mockRoute(
      StudioAgentsRoutes.getVersions,
      ({ params }) => world.agentVersions[params.agentId] ?? [],
    ),
    mockRoute(StudioAgentSettingsRoutes.getModels, () => world.agentModels),
    // As the API does, a change goes to the draft, which starts from the newest version.
    mockRoute(StudioAgentSettingsRoutes.updateDraft, ({ params, payload }) => {
      world.settingsUpdates.push(payload)
      const versions = world.agentVersions[params.agentId] ?? []
      const newest = versions.find((version) => version.isDraft) ?? versions[0]
      if (!newest) return apiError(404)
      // The tags that join or leave only tell the API what to index: no version keeps them.
      const { greetingMessage, tagsToAdd: _added, tagsToRemove: _removed, ...changes } = payload
      const draft = buildAgentVersion({
        ...newest,
        ...(newest.isDraft
          ? {}
          : {
              id: crypto.randomUUID(),
              isDraft: true,
              isProduction: false,
              name: undefined,
              revision: Math.max(...versions.map((version) => version.revision)) + 1,
            }),
        ...changes,
        ...(greetingMessage === undefined ? {} : { greetingMessage: greetingMessage ?? undefined }),
        updatedAt: Date.now(),
      })
      world.agentVersions[params.agentId] = [
        draft,
        ...versions.filter((version) => !version.isDraft),
      ]
      return { success: true }
    }),
    ...agentSettingsHandlers(world),
    ...agentVersionHandlers(world),
    ...invitationHandlers(world),
    ...agentSessionHandlers(world),
    ...conversationHandlers(world),
    ...memoryHandlers(world),
    // The list first: its path would read as a session whose id is "sessions".
    mockRoute(StudioSafetyReviewRoutes.listSessions, ({ query }) => {
      const rows = world.reviewSessionRows[query.categoryId] ?? []
      const start = (query.page - 1) * query.limit
      return {
        sessions: rows.slice(start, start + query.limit),
        total: rows.length,
        page: query.page,
        limit: query.limit,
      }
    }),
    mockRoute(StudioSafetyReviewRoutes.getSession, ({ params }) => {
      const session = world.reviewedSessions[params.agentSessionId]
      if (!session) return apiError(404)
      world.openedReviews.push(params.agentSessionId)
      return session
    }),
    mockRoute(StudioFeedbackRoutes.getAllOfAgent, ({ params }) => ({
      feedbacks: world.feedbacks[params.agentId] ?? [],
    })),
    mockRoute(
      StudioAgentSessionsRoutes.getSubSessions,
      ({ params }) => world.subSessions[params.agentSessionId] ?? [],
    ),
    ...testCaseHandlers(world),
    ...agentMembersHandlers(world, me),
    ...analyticsHandlers(world),
    ...extractionHandlers(world),
  ]
}

/**
 * The analytics of an agent: one point per day of the period asked, as the API fills them, with
 * 0 for a day the world holds nothing for.
 */
function analyticsHandlers(world: StudioWorld) {
  const DAY = 24 * 60 * 60 * 1000
  /** The days of a period, as the API buckets them: UTC dates. */
  const daysOf = (range: { startAt: number; endAt: number }) => {
    world.analyticsRanges.push(range)
    const days: string[] = []
    const first = new Date(range.startAt).setUTCHours(0, 0, 0, 0)
    for (let moment = first; moment <= range.endAt; moment += DAY) {
      days.push(new Date(moment).toISOString().slice(0, 10))
    }
    return days
  }
  const dayOf = (agentId: string, date: string) =>
    (world.agentAnalytics[agentId] ?? []).find((day) => day.date === date)
  return [
    mockRoute(StudioAnalyticsRoutes.getConversationsPerDay, ({ params, query }) =>
      daysOf(query).map((date) => ({
        date,
        value: dayOf(params.agentId, date)?.conversations ?? 0,
      })),
    ),
    mockRoute(StudioAnalyticsRoutes.getAvgUserQuestionsPerSessionPerDay, ({ params, query }) =>
      daysOf(query).map((date) => ({
        date,
        value: dayOf(params.agentId, date)?.averageQuestions ?? 0,
      })),
    ),
    mockRoute(StudioAnalyticsRoutes.getEmptySessionsPerDay, ({ params, query }) =>
      daysOf(query).map((date) => ({
        date,
        value: dayOf(params.agentId, date)?.emptySessions ?? 0,
      })),
    ),
    mockRoute(StudioAnalyticsRoutes.getConversationsByCategoryPerDay, ({ params, query }) =>
      daysOf(query).flatMap((date) => {
        const day = dayOf(params.agentId, date)
        if (!day) return []
        const tagged = Object.entries(day.categories).map(([categoryName, value]) => ({
          date,
          categoryId: world.sessionCategories.find((category) => category.name === categoryName)
            ?.id,
          categoryName,
          value,
          isUncategorized: false,
        }))
        return day.uncategorized > 0
          ? [...tagged, { date, categoryName: "", value: day.uncategorized, isUncategorized: true }]
          : tagged
      }),
    ),
  ]
}

/**
 * The members of an agent and the invitations to it. An agent the world lists no member for has
 * one: the signed-in person, who owns it.
 */
function agentMembersHandlers(world: StudioWorld, me: MeOutputDto) {
  const membersOf = (agentId: string) => {
    const known = world.agentMembers[agentId]
    if (known) return known
    const owner = buildAgentMember({
      userId: me.user.id,
      userName: me.user.name,
      userEmail: me.user.email,
      roles: [AGENT_ROLES.owner],
    })
    world.agentMembers[agentId] = [owner]
    return [owner]
  }
  return [
    mockRoute(StudioAgentMembersRoutes.getAll, ({ params }) => membersOf(params.agentId)),
    mockRoute(StudioAgentMembersRoutes.getAssignableRoles, () => ({
      agent: ASSIGNABLE_AGENT_ROLES,
    })),
    mockRoute(StudioAgentMembersRoutes.addRoles, ({ params, payload }) => {
      const added = ASSIGNABLE_AGENT_ROLES.filter((role) => payload.roleKeys.includes(role.key))
      world.agentMembers[params.agentId] = membersOf(params.agentId).map((member) =>
        payload.userIds.includes(member.userId)
          ? {
              ...member,
              roles: [
                ...member.roles,
                ...added.filter((role) => !member.roles.some((held) => held.key === role.key)),
              ],
            }
          : member,
      )
      return { success: true }
    }),
    mockRoute(StudioAgentMembersRoutes.removeMany, ({ params, payload }) => {
      world.agentMembers[params.agentId] = membersOf(params.agentId).filter(
        (member) => !payload.userIds.includes(member.userId),
      )
      return { success: true }
    }),
    // As the API does: nobody changes their own roles, an owner's role stays, and a member left
    // with no role is no longer listed.
    mockRoute(StudioAgentMembersRoutes.removeRole, ({ params }) => {
      if (params.userId === me.user.id || params.roleKey === AGENT_ROLES.owner.key) {
        return apiError(403)
      }
      const members = membersOf(params.agentId)
      const holder = members.find((member) => member.userId === params.userId)
      if (!holder?.roles.some((role) => role.key === params.roleKey)) return apiError(404)
      world.agentMembers[params.agentId] = members
        .map((member) =>
          member === holder
            ? { ...member, roles: member.roles.filter((role) => role.key !== params.roleKey) }
            : member,
        )
        .filter((member) => member.roles.length > 0)
      return { success: true }
    }),
    mockRoute(StudioAgentMembersRoutes.getInvitations, ({ params }) => ({
      invitations: world.agentInvitations[params.agentId] ?? [],
    })),
    mockRoute(StudioAgentMembersRoutes.invite, ({ params, payload }) => {
      world.sentInvitations.push(payload)
      const pending = world.agentInvitations[params.agentId] ?? []
      // As the API does: an email that already has a pending invitation gets no second one.
      const invited = payload.emails
        .filter((email) => !pending.some((invitation) => invitation.invitedEmail === email))
        .map((email) => buildAgentInvitation({ invitedEmail: email, invitedAt: Date.now() }))
      world.agentInvitations[params.agentId] = [...pending, ...invited]
      return { emailSent: world.sendsInvitationEmails }
    }),
    mockRoute(StudioAgentMembersRoutes.revokeInvitation, ({ params }) => {
      world.agentInvitations[params.agentId] = (
        world.agentInvitations[params.agentId] ?? []
      ).filter((invitation) => invitation.id !== params.invitationId)
      return { success: true }
    }),
  ]
}

/** What an agent's settings read beside its versions, and the settings no version holds. */
function agentSettingsHandlers(world: StudioWorld) {
  /** How an agent is embedded: off, with a token of its own, until the person changes it. */
  const embedConfigOf = (agentId: string) =>
    world.embedConfigs[agentId] ?? {
      embedToken: `embed-token-${agentId}`,
      isEnabled: false,
      integrationMode: "widget" as const,
      allowedOrigins: [],
      isPublicPageEnabled: false,
      title: null,
      logoUrl: null,
      primaryColor: null,
      bannerText: null,
    }
  /** Turns an MCP server on or off in every version of an agent: no version holds it. */
  const setMcpServer = (agentId: string, mcpServerId: string, isEnabled: boolean) => {
    const server = world.mcpServers.find((candidate) => candidate.id === mcpServerId)
    if (!server) return apiError(404)
    world.agentVersions[agentId] = (world.agentVersions[agentId] ?? []).map((version) => ({
      ...version,
      mcpServers: [
        ...version.mcpServers.filter((candidate) => candidate.id !== mcpServerId),
        { id: server.id, name: server.name, enabled: isEnabled },
      ],
    }))
    return { success: true }
  }
  return [
    mockRoute(StudioAgentSettingsRoutes.renameAgent, ({ params, payload }) => {
      const agent = world.agents.find((candidate) => candidate.id === params.agentId)
      if (!agent) return apiError(404)
      agent.name = payload.name
      world.agentRenames.push(payload.name)
      return { success: true }
    }),
    mockRoute(StudioAgentSettingsRoutes.getDocumentTags, () => world.documentTags),
    mockRoute(StudioAgentSettingsRoutes.createDocumentTag, ({ payload }) => {
      const created = { id: crypto.randomUUID(), name: payload.name }
      world.documentTags.push(created)
      return created
    }),
    mockRoute(StudioAgentSettingsRoutes.getResourceLibraries, () => world.resourceLibraries),
    mockRoute(StudioAgentSettingsRoutes.getEmbeddingModels, () => world.embeddingModels),
    mockRoute(StudioAgentSettingsRoutes.enableEmbeddingModel, ({ payload }) => {
      // Enabling a model starts its embedding, or starts a failed one again.
      const known = world.embeddingModels.find((model) => model.modelName === payload.modelName)
      const enabled =
        known ?? buildEmbeddingModel({ modelName: payload.modelName, processedChunks: 0 })
      enabled.status = "pending"
      enabled.error = null
      if (!known) world.embeddingModels.push(enabled)
      return enabled
    }),
    mockRoute(StudioAgentSettingsRoutes.setDefaultEmbeddingModel, ({ params }) => {
      const chosen = world.embeddingModels.find(
        (model) => model.id === params.projectEmbeddingModelId,
      )
      if (!chosen) return apiError(404)
      for (const model of world.embeddingModels) model.isDefault = model === chosen
      return chosen
    }),
    mockRoute(StudioAgentSettingsRoutes.getOrganizationProjects, ({ params }) =>
      world.projects
        .filter((project) => project.organizationId === params.organizationId)
        .map((project) => ({ id: project.id, agentSessionCategories: world.sessionCategories })),
    ),
    mockRoute(StudioAgentSettingsRoutes.getMcpServers, () => world.mcpServers),
    mockRoute(StudioAgentSettingsRoutes.inspectMcpServer, () => ({
      status: "connected" as const,
      tools: [
        { name: "search_tickets", description: "Find the tickets that match a few words." },
        { name: "create_ticket", description: null },
      ],
      error: null,
    })),
    mockRoute(StudioAgentSettingsRoutes.enableMcpServer, ({ params }) =>
      setMcpServer(params.agentId, params.mcpServerId, true),
    ),
    mockRoute(StudioAgentSettingsRoutes.disableMcpServer, ({ params }) =>
      setMcpServer(params.agentId, params.mcpServerId, false),
    ),
    mockRoute(
      StudioAgentSettingsRoutes.getSubAgents,
      ({ params }) => world.subAgents[params.agentId] ?? [],
    ),
    mockRoute(StudioAgentSettingsRoutes.replaceSubAgents, ({ params, payload }) => {
      world.subAgents[params.agentId] = payload.subAgents
      return payload.subAgents
    }),
    mockRoute(StudioAgentSettingsRoutes.getEmbedConfig, ({ params }) =>
      embedConfigOf(params.agentId),
    ),
    mockRoute(StudioAgentSettingsRoutes.updateEmbedConfig, ({ params, payload }) => {
      const config = { ...embedConfigOf(params.agentId), ...payload }
      world.embedConfigs[params.agentId] = config
      return config
    }),
  ]
}

/** What the history of an agent's versions does: save the draft, publish, restore, delete. */
function agentVersionHandlers(world: StudioWorld) {
  const versionsOf = (agentId: string) => world.agentVersions[agentId] ?? []
  return [
    // As the API does, the draft becomes a saved version, in production when asked or when it
    // is the first one.
    mockRoute(StudioAgentSettingsRoutes.saveVersion, ({ params, payload }) => {
      const versions = versionsOf(params.agentId)
      const draft = versions.find((version) => version.revision === params.revision)
      if (!draft?.isDraft) return apiError(404)
      const isProduction =
        payload.setAsProduction === true || !versions.some((version) => version.isProduction)
      world.agentVersions[params.agentId] = versions.map((version) =>
        version === draft
          ? {
              ...draft,
              isDraft: false,
              isProduction,
              name: payload.revisionName,
              description: payload.revisionDesc,
              updatedAt: Date.now(),
            }
          : { ...version, isProduction: isProduction ? false : version.isProduction },
      )
      return { success: true }
    }),
    mockRoute(StudioAgentSettingsRoutes.setProductionVersion, ({ params }) => {
      const versions = versionsOf(params.agentId)
      if (!versions.some((version) => version.revision === params.revision && !version.isDraft)) {
        return apiError(404)
      }
      world.agentVersions[params.agentId] = versions.map((version) => ({
        ...version,
        isProduction: version.revision === params.revision,
      }))
      return { success: true }
    }),
    // As the API does, the settings of the version go to the draft, which takes its place when
    // there is one already.
    mockRoute(StudioAgentSettingsRoutes.restoreVersion, ({ params }) => {
      const versions = versionsOf(params.agentId)
      const restored = versions.find((version) => version.revision === params.revision)
      if (!restored) return apiError(404)
      const draft = versions.find((version) => version.isDraft)
      world.agentVersions[params.agentId] = [
        buildAgentVersion({
          ...restored,
          id: draft?.id ?? crypto.randomUUID(),
          revision: draft?.revision ?? Math.max(...versions.map((version) => version.revision)) + 1,
          isDraft: true,
          isProduction: false,
          name: undefined,
          description: undefined,
          updatedAt: Date.now(),
        }),
        ...versions.filter((version) => !version.isDraft),
      ]
      return { success: true }
    }),
    mockRoute(StudioAgentSettingsRoutes.archiveVersion, ({ params }) => {
      const versions = versionsOf(params.agentId)
      const archived = versions.find((version) => version.revision === params.revision)
      // As the API does, the version in production stays.
      if (!archived || archived.isProduction) return apiError(404)
      world.agentVersions[params.agentId] = versions.filter((version) => version !== archived)
      return { success: true }
    }),
  ]
}

/** A reply saved as a test case: the project's datasets, the drafts of an LLM, the save. */
function testCaseHandlers(world: StudioWorld) {
  return [
    mockRoute(StudioTestCasesRoutes.getDatasets, () => world.testCaseDatasets),
    mockRoute(StudioTestCasesRoutes.draftInput, ({ payload }) => {
      const inputMode = payload.inputMode ?? "conversation"
      return {
        inputMode,
        input:
          inputMode === "conversation"
            ? "How is a refund counted after a downgrade to a smaller plan?"
            : "And after a downgrade?",
        lastUserMessage: "And after a downgrade?",
        earlierTurnCount: 2,
      }
    }),
    mockRoute(StudioTestCasesRoutes.draftExpectedOutput, ({ payload }) => ({
      expectedOutput: `The refund is counted by day. (${payload.comment})`,
    })),
    mockRoute(StudioTestCasesRoutes.anonymize, ({ payload }) => ({
      text: payload.text.replace("a smaller plan", "[plan]"),
    })),
    mockRoute(StudioTestCasesRoutes.createOne, ({ payload }) => {
      world.savedTestCases.push(payload)
      // A record of a new dataset creates the dataset with it.
      const created = payload.newDatasetName
        ? { id: crypto.randomUUID(), name: payload.newDatasetName, recordCount: 0 }
        : null
      if (created) world.testCaseDatasets.push(created)
      const dataset =
        created ?? world.testCaseDatasets.find((candidate) => candidate.id === payload.datasetId)
      if (!dataset) return apiError(404)
      dataset.recordCount += 1
      return { datasetId: dataset.id, recordId: crypto.randomUUID() }
    }),
  ]
}

/** What an agent remembers about the person in its playground: read, forget, answer proposals. */
function memoryHandlers(world: StudioWorld) {
  return [
    mockRoute(StudioMemoriesRoutes.getAll, ({ params }) => world.memories[params.agentId] ?? []),
    mockRoute(StudioMemoriesRoutes.deleteOne, ({ params }) => {
      world.memories[params.agentId] = (world.memories[params.agentId] ?? []).filter(
        (memory) => memory.id !== params.memoryId,
      )
      return { success: true }
    }),
    mockRoute(StudioMemoriesRoutes.deleteAll, ({ params }) => {
      world.memories[params.agentId] = []
      return { success: true }
    }),
    mockRoute(StudioMemoriesRoutes.resolveProposals, ({ params, payload }) => {
      for (const decision of payload.decisions) {
        world.memories[params.agentId] = (world.memories[params.agentId] ?? []).flatMap(
          (memory): MemoryOutputDto[] => {
            if (memory.id !== decision.memoryId) return [memory]
            if (decision.decision === "reject") return []
            return [{ ...memory, status: "saved", content: decision.content ?? memory.content }]
          },
        )
      }
      return world.memories[params.agentId] ?? []
    }),
  ]
}

/** A playground conversation: start one, read its messages, send a message. */
function conversationHandlers(world: StudioWorld) {
  return [
    mockRoute(StudioConversationsRoutes.createOne, ({ params, payload }) => {
      world.startedConversations.push(payload)
      const conversation = buildConversationSession({
        title: undefined,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      })
      world.conversationSessions[params.agentId] = [
        conversation,
        ...(world.conversationSessions[params.agentId] ?? []),
      ]
      // As the API does, the conversation opens with the agent's greeting, when it has one.
      const agent = world.agents.find((candidate) => candidate.id === params.agentId)
      const greetingMessage = (
        agent?.draftRevision ??
        agent?.latestSavedRevision ??
        agent?.currentRevision
      )?.greetingMessage
      world.messages[conversation.id] = greetingMessage?.trim()
        ? [buildConversationMessage({ content: greetingMessage, createdAt: Date.now() })]
        : []
      return { id: conversation.id }
    }),
    mockRoute(StudioConversationsRoutes.createMessageFeedback, () => ({ success: true })),
    mockRoute(StudioDocumentsRoutes.getIsPublic, () => ({ isPublicDocument: true })),
    mockRoute(StudioDocumentsRoutes.getTemporaryUrl, () => ({
      url: "https://example.org/pricing-guide.pdf",
    })),
    mockRoute(StudioConversationsRoutes.getMcpAppsHtml, () => []),
    mockRoute(StudioConversationsRoutes.presignAttachment, () => {
      const attachmentDocumentId = crypto.randomUUID()
      return {
        attachmentDocumentId,
        uploadUrl: `${ATTACHMENT_STORAGE_ORIGIN}/uploads/${attachmentDocumentId}`,
      }
    }),
    // The signed URL of the storage, which no contract describes: it takes the file's bytes.
    http.put(
      `${ATTACHMENT_STORAGE_ORIGIN}/uploads/:attachmentDocumentId`,
      () => new HttpResponse(null, { status: 200 }),
    ),
    mockRoute(StudioConversationsRoutes.getAttachmentUrl, ({ params }) => ({
      url: `${ATTACHMENT_STORAGE_ORIGIN}/files/${params.attachmentDocumentId}`,
    })),
    // One route of the API answers the chat's messages and the app's read of their revisions.
    mockRoute(messagesWithRevisionRoute, ({ params }) => {
      const messages = world.messages[params.agentSessionId]
      if (!messages) return apiError(404)
      return messages.map((message) => ({
        ...message,
        agentRevision: world.messageRevisions[message.id],
        agentId: world.messageAgents[message.id],
      }))
    }),
    // The route the app sends in place of the chat's `getSpeechAvailability`, at the same path:
    // the voice of the version asked, else of the draft, else of the newest saved version.
    mockRoute(StudioConversationsRoutes.getSpeechAvailabilityAtRevision, ({ params, query }) => {
      const versions = world.agentVersions[params.agentId] ?? []
      const version =
        query.agentSettingsRevision === undefined
          ? (versions.find((candidate) => candidate.isDraft) ?? versions[0])
          : versions.find((candidate) => candidate.revision === query.agentSettingsRevision)
      return {
        dictation: Boolean(version?.dictationModel),
        readAloud: Boolean(version?.readAloudModel),
      }
    }),
    // The route the app sends in place of the chat's `streamReply`, at the same path.
    mockStreamRoute(StudioConversationsRoutes.streamReplyAtRevision, ({ params, payload }) => {
      const { content, attachmentDocumentId, agentSettingsRevision } = payload
      world.replyRevisions.push(agentSettingsRevision)
      // With no revision asked, the API runs the draft first, then the newest saved version.
      const versions = world.agentVersions[params.agentId] ?? []
      const ranRevision =
        agentSettingsRevision ??
        (versions.find((version) => version.isDraft) ?? versions[0])?.revision
      const reply = buildConversationMessage({
        content:
          `Here is what I found about "${content}". ` +
          "The answer depends on your plan, so here are the options that apply to you:\n\n" +
          "1. **Starter**, for a single team.\n2. **Pro**, for several teams.",
      })
      const thread = world.messages[params.agentSessionId] ?? []
      world.messages[params.agentSessionId] =
        payload.retryReplyId && thread.at(-1)?.id === payload.retryReplyId
          ? [...thread.slice(0, -1), reply]
          : [
              ...thread,
              buildConversationMessage({ role: "user", content, attachmentDocumentId }),
              reply,
            ]
      if (ranRevision !== undefined) world.messageRevisions[reply.id] = ranRevision
      for (const conversation of world.conversationSessions[params.agentId] ?? []) {
        if (conversation.id === params.agentSessionId && conversation.title === undefined) {
          conversation.title = content.slice(0, 40)
        }
      }
      return [
        { event: { type: "start", messageId: reply.id } },
        ...chunksOf(reply.content).map(
          (chunk): ReplyFrame => ({
            event: { type: "chunk", messageId: reply.id, content: chunk },
          }),
        ),
        { event: { type: "end", messageId: reply.id, fullContent: reply.content } },
      ]
    }),
  ]
}

/** The person's playground sessions with an agent: a deleted one leaves its list. */
function agentSessionHandlers(world: StudioWorld) {
  return [
    mockRoute(
      StudioAgentSessionsRoutes.getConversations,
      ({ params }) => world.conversationSessions[params.agentId] ?? [],
    ),
    mockRoute(StudioAgentSessionsRoutes.deleteConversation, ({ params }) => {
      const sessions = world.conversationSessions[params.agentId] ?? []
      if (!sessions.some((session) => session.id === params.agentSessionId)) return apiError(404)
      world.conversationSessions[params.agentId] = sessions.filter(
        (session) => session.id !== params.agentSessionId,
      )
      // As the API does, a deleted conversation's messages are gone with it.
      delete world.messages[params.agentSessionId]
      return { success: true }
    }),
  ]
}

/** The person's invitations: an answered one leaves the list. */
function invitationHandlers(world: StudioWorld) {
  const answer = (invitationId: string) => {
    const pending = world.myInvitations.find((invitation) => invitation.id === invitationId)
    if (!pending) return apiError(404)
    world.myInvitations = world.myInvitations.filter((invitation) => invitation !== pending)
    return { success: true }
  }
  return [
    mockRoute(StudioMyInvitationsRoutes.getMine, () => ({ invitations: world.myInvitations })),
    mockRoute(StudioMyInvitationsRoutes.acceptOne, ({ params }) => answer(params.invitationId)),
    mockRoute(StudioMyInvitationsRoutes.declineOne, ({ params }) => answer(params.invitationId)),
  ]
}

/** The API as each test starts from it: the signed-in person, and the main world, built afresh. */
export function studioHandlers(world: StudioWorld = buildStudioWorld()) {
  return worldHandlers(world)
}
