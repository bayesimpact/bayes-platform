import { Injectable, NotFoundException } from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import { IsNull, type Repository } from "typeorm"
import { v4 } from "uuid"
import { ConnectRepository } from "@/common/entities/connect-repository"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
import {
  resolveSessionStartPromptVariables,
  withDocumentTagFilter,
} from "@/common/utils/prompt-variables"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentSessionCategoryRepository } from "@/domains/agents/session-categories/agent-session-category.repository"
import { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import type {
  BaseAgentSessionType,
  ConversationAgentSessionType,
} from "../base-agent-sessions/base-agent-sessions.types"
import type { AgentSessionCategory } from "../session-categories/agent-session-category.entity"
import { AgentMessage } from "../shared/agent-session-messages/agent-message.entity"
import {
  recoverAbortedStream,
  recoverAbortedStreams,
} from "../shared/agent-session-messages/stream-recovery"
import { ConversationAgentSession } from "./conversation-agent-session.entity"
import { ConversationAgentSessionCategory } from "./conversation-agent-session-category.entity"

const MAX_AUTO_SESSION_CATEGORIES = 5

@Injectable()
export class ConversationAgentSessionsService {
  private readonly conversationAgentSessionConnectRepository: ConnectRepository<ConversationAgentSession>
  private readonly agentMessageConnectRepository: ConnectRepository<AgentMessage>
  private readonly agentSettingsConnectRepository: ConnectRepository<AgentSettings>
  private readonly conversationAgentSessionRepository: Repository<ConversationAgentSession>
  private readonly conversationAgentSessionCategoryRepository: Repository<ConversationAgentSessionCategory>

  constructor(
    @InjectRepository(ConversationAgentSession)
    conversationAgentSessionRepository: Repository<ConversationAgentSession>,

    @InjectRepository(AgentMessage)
    agentMessageRepository: Repository<AgentMessage>,

    @InjectRepository(AgentSettings)
    agentSettingsRepository: Repository<AgentSettings>,
    @InjectRepository(ConversationAgentSessionCategory)
    conversationAgentSessionCategoryRepository: Repository<ConversationAgentSessionCategory>,
    private readonly agentSessionCategoryRepository: AgentSessionCategoryRepository,
  ) {
    this.conversationAgentSessionConnectRepository = new ConnectRepository(
      conversationAgentSessionRepository,
      "conversationAgentSession",
    )
    this.agentMessageConnectRepository = new ConnectRepository(
      agentMessageRepository,
      "agentMessage",
    )
    this.agentSettingsConnectRepository = new ConnectRepository(
      agentSettingsRepository,
      "agentSettings",
    )
    this.conversationAgentSessionRepository = conversationAgentSessionRepository
    this.conversationAgentSessionCategoryRepository = conversationAgentSessionCategoryRepository
  }

  async listMessagesForSession({
    agentSessionId,
    connectScope,
  }: {
    agentSessionId: string
    connectScope: RequiredConnectScope
  }): Promise<AgentMessage[]> {
    // A reply whose stream died with the server would otherwise be listed as live forever.
    await recoverAbortedStreams({
      agentMessageConnectRepository: this.agentMessageConnectRepository,
      connectScope,
      sessionId: agentSessionId,
    })
    return this.agentMessageConnectRepository.find(connectScope, {
      where: { sessionId: agentSessionId },
      order: { createdAt: "ASC" },
      // Joined so the DTO can report the revision that produced each message.
      relations: { agentSettings: true },
    })
  }

  /**
   * One message of the given session. The session is part of the lookup: the client polls this
   * with ids it holds, and a read that also settles stale streams must not reach into another
   * session of the same project.
   */
  async getMessageById({
    id,
    agentSessionId,
    connectScope,
  }: {
    id: string
    agentSessionId: string
    connectScope: RequiredConnectScope
  }): Promise<AgentMessage | null> {
    const [message] = await this.agentMessageConnectRepository.find(connectScope, {
      where: { id, sessionId: agentSessionId },
      relations: { agentSettings: true },
      take: 1,
    })
    if (!message) return null
    // The client polls this after a refresh until the reply settles; a dead stream must settle too.
    return recoverAbortedStream({
      agentMessageConnectRepository: this.agentMessageConnectRepository,
      connectScope,
      message,
    })
  }

  /** Whether a message of the session carries this attachment. */
  async hasMessageWithAttachment({
    agentSessionId,
    attachmentDocumentId,
    connectScope,
  }: {
    agentSessionId: string
    attachmentDocumentId: string
    connectScope: RequiredConnectScope
  }): Promise<boolean> {
    const [message] = await this.agentMessageConnectRepository.find(connectScope, {
      where: { sessionId: agentSessionId, attachmentDocumentId },
      select: { id: true },
      take: 1,
    })
    return message !== undefined
  }

  async getAllSessionsForAgent({
    connectScope,
    agentId,
    userId,
    type,
  }: {
    connectScope: RequiredConnectScope
    agentId: string
    userId: string
    type: BaseAgentSessionType
  }): Promise<ConversationAgentSession[]> {
    return await this.conversationAgentSessionConnectRepository.find(connectScope, {
      // Exclude sub-sessions (those with a parent session): these are internal
      // artifacts created when a parent agent delegates to this conversation
      // agent, not user-facing sessions. Purged sessions (retention, #677) are
      // empty husks: they stay out of the list too.
      where: { agentId, userId, type, parentSessionId: IsNull(), purgedAt: IsNull() },
      order: { createdAt: "DESC" },
      relations: { forms: { agent: true } },
    })
  }

  /**
   * Finds the conversation sub-session spawned by a parent agent session for a
   * given conversation sub-agent, or creates it if it does not exist yet. A
   * single sub-session is reused across parent turns so the sub-agent's runs all
   * land in one persistent trace.
   */
  async findOrCreateSubSession({
    connectScope,
    agentId,
    userId,
    parentSessionId,
    type,
  }: {
    connectScope: RequiredConnectScope
    agentId: string
    userId: string
    parentSessionId: string
    type: ConversationAgentSessionType
  }): Promise<ConversationAgentSession> {
    const existing = await this.conversationAgentSessionConnectRepository.find(connectScope, {
      where: { agentId, parentSessionId, type },
      take: 1,
    })
    if (existing[0]) return existing[0]

    return this.conversationAgentSessionConnectRepository.createAndSave(connectScope, {
      agentId,
      userId,
      type,
      parentSessionId,
      expiresAt: null,
      traceId: v4(),
    })
  }

  async createSession({
    connectScope,
    agentSettingsId,
    userId,
    type,
    variables,
    documentTagId,
  }: {
    connectScope: RequiredConnectScope
    agentSettingsId: string
    userId: string
    type: ConversationAgentSessionType
    /**
     * Values of the {{variables}} the settings revision's instructions declare.
     * A declared variable without a value falls back to the revision's defaults;
     * with neither, the session is refused (400 MISSING_PROMPT_VARIABLES).
     */
    variables?: Record<string, string>
    /**
     * The id of the tag the conversation picks for the revision's document tag filter: the value of
     * the filter's variable, over any in `variables`. Ignored when the revision has no filter. A
     * tag the filter does not offer refuses the session, as a missing one does.
     */
    documentTagId?: string
  }): Promise<ConversationAgentSession> {
    const agentSettings = await this.agentSettingsConnectRepository.getOneById(
      connectScope,
      agentSettingsId,
    )
    if (!agentSettings)
      throw new NotFoundException(`AgentSettings with id ${agentSettingsId} not found`)

    const session = await this.conversationAgentSessionConnectRepository.createAndSave(
      connectScope,
      {
        agentId: agentSettings.agentId,
        userId,
        type,
        expiresAt: null,
        traceId: v4(),
        variables: resolveSessionStartPromptVariables(
          agentSettings,
          withDocumentTagFilter(agentSettings, variables, documentTagId),
        ),
      },
    )

    const greetingMessage = agentSettings.greetingMessage
    if (greetingMessage && greetingMessage.trim().length > 0) {
      const now = new Date()
      await this.agentMessageConnectRepository.createAndSave(
        connectScope,

        {
          sessionId: session.id,
          agentSettingsId: agentSettings.id,
          role: "assistant",
          content: greetingMessage,
          status: "completed",
          startedAt: now,
          completedAt: now,
        },
      )
    }

    return session
  }

  async findById({
    id,
    connectScope,
  }: {
    id: string
    connectScope: RequiredConnectScope
  }): Promise<ConversationAgentSession | null> {
    return await this.conversationAgentSessionConnectRepository.getOneById(connectScope, id)
  }

  /**
   * Lists the sub-sessions spawned by a given parent agent session. These are
   * the persistent sessions created when a parent agent delegates to a
   * sub-agent (see {@link findOrCreateSubSession}). Scoped to the requesting
   * user to match {@link getAllSessionsForAgent} visibility.
   */
  async listSubSessions({
    connectScope,
    parentSessionId,
    userId,
    type,
  }: {
    connectScope: RequiredConnectScope
    parentSessionId: string
    userId: string
    type: BaseAgentSessionType
  }): Promise<ConversationAgentSession[]> {
    return this.conversationAgentSessionConnectRepository.find(connectScope, {
      where: { parentSessionId, userId, type, purgedAt: IsNull() },
      order: { createdAt: "ASC" },
      relations: { forms: { agent: true } },
    })
  }

  /**
   * Hands the conversation to a sub-agent: its turns answer the user in this
   * session until it concludes. No-op for an unknown session.
   */
  async setActiveAgent({
    connectScope,
    sessionId,
    activeAgentId,
  }: {
    connectScope: RequiredConnectScope
    sessionId: string
    activeAgentId: string
  }): Promise<void> {
    await this.conversationAgentSessionConnectRepository.updateManyBy({
      connectScope,
      where: { id: sessionId },
      fields: { activeAgentId },
    })
  }

  /**
   * Hands the conversation back to the session's agent, only if the given
   * sub-agent is still the one in control: a stale conclusion must not undo a
   * newer handoff.
   */
  async clearActiveAgentIfCurrent({
    connectScope,
    sessionId,
    expectedActiveAgentId,
  }: {
    connectScope: RequiredConnectScope
    sessionId: string
    expectedActiveAgentId: string
  }): Promise<void> {
    await this.conversationAgentSessionConnectRepository.updateManyBy({
      connectScope,
      where: { id: sessionId, activeAgentId: expectedActiveAgentId },
      fields: { activeAgentId: null },
    })
  }

  async getCurrentCategoryNamesForSession({
    connectScope,
    sessionId,
  }: {
    connectScope: RequiredConnectScope
    sessionId: string
  }): Promise<string[]> {
    const session = await this.conversationAgentSessionRepository.findOne({
      where: {
        id: sessionId,
        organizationId: connectScope.organizationId,
        projectId: connectScope.projectId,
      },
      relations: {
        sessionCategories: { agentSessionCategory: true },
      },
      order: {
        sessionCategories: { createdAt: "ASC" },
      },
    })

    if (!session) {
      throw new NotFoundException(`ConversationAgentSession with id ${sessionId} not found`)
    }

    return session.sessionCategories.map(
      (sessionCategory) => sessionCategory.agentSessionCategory.name,
    )
  }

  async recalculateSessionMetadataFromMessages({
    connectScope,
    sessionId,
    selectedCategoryNames,
    suggestedTitle,
  }: {
    connectScope: RequiredConnectScope
    sessionId: string
    selectedCategoryNames: string[]
    suggestedTitle: string | null
  }): Promise<{ suggestedTitle: string | null; selectedCategoryNames: string[] }> {
    const session = await this.conversationAgentSessionRepository.findOne({
      where: {
        id: sessionId,
        organizationId: connectScope.organizationId,
        projectId: connectScope.projectId,
      },
      relations: {
        agent: { sessionCategories: true },
      },
    })

    if (!session) {
      throw new NotFoundException(`ConversationAgentSession with id ${sessionId} not found`)
    }

    const selectedCategories = this.selectCategoriesByName({
      requestedCategoryNames: selectedCategoryNames,
      categories: session.agent.sessionCategories ?? [],
    })

    await this.replaceSessionCategories({
      sessionId: session.id,
      selectedCategories,
    })
    await this.updateSessionTitle({
      session,
      suggestedTitle,
    })

    return {
      suggestedTitle: session.title,
      selectedCategoryNames: selectedCategories.map((category) => category.name),
    }
  }

  private selectCategoriesByName({
    requestedCategoryNames,
    categories,
  }: {
    requestedCategoryNames: string[]
    categories: AgentSessionCategory[]
  }): AgentSessionCategory[] {
    if (categories.length === 0 || requestedCategoryNames.length === 0) {
      return []
    }

    const categoryByName = new Map(
      categories.map((category) => [category.name.toLowerCase(), category] as const),
    )

    const normalizedUniqueRequestedCategoryNames = [
      ...new Set(
        requestedCategoryNames.map((requestedCategoryName) =>
          requestedCategoryName.trim().toLowerCase(),
        ),
      ),
    ]

    return normalizedUniqueRequestedCategoryNames
      .map((normalizedCategoryName) => categoryByName.get(normalizedCategoryName))
      .filter((category): category is AgentSessionCategory => category !== undefined)
      .slice(0, MAX_AUTO_SESSION_CATEGORIES)
  }

  private async replaceSessionCategories({
    sessionId,
    selectedCategories,
  }: {
    sessionId: string
    selectedCategories: AgentSessionCategory[]
  }): Promise<void> {
    await this.conversationAgentSessionCategoryRepository.delete({
      conversationAgentSessionId: sessionId,
    })

    if (selectedCategories.length > 0) {
      // The revision read now is the one the classification just used, short of a change made
      // during the turn.
      const revisionIdByCategoryId =
        await this.agentSessionCategoryRepository.findCurrentRevisionIds(
          selectedCategories.map((selectedCategory) => selectedCategory.id),
        )
      await this.conversationAgentSessionCategoryRepository.save(
        selectedCategories.map((selectedCategory) =>
          this.conversationAgentSessionCategoryRepository.create({
            conversationAgentSessionId: sessionId,
            agentSessionCategoryId: selectedCategory.id,
            projectAgentSessionCategoryRevisionId:
              revisionIdByCategoryId.get(selectedCategory.id) ?? null,
          }),
        ),
      )
    }
  }

  private async updateSessionTitle({
    session,
    suggestedTitle,
  }: {
    session: ConversationAgentSession
    suggestedTitle: string | null
  }): Promise<void> {
    const nextTitle = suggestedTitle?.trim() || null
    if (session.title === nextTitle) {
      return
    }
    session.title = nextTitle
    await this.conversationAgentSessionRepository.save(session)
  }
}
