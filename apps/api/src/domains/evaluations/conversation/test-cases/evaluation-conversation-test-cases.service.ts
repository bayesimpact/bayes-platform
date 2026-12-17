import type {
  EvaluationConversationTestCaseDto,
  EvaluationConversationTestCaseInputDraftDto,
  EvaluationConversationTestCaseInputMode,
} from "@bayes-platform/api-contracts"
import { Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common"
import type { RequiredConnectScope } from "@/common/entities/connect-required-fields"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { TransactionService } from "@/common/transaction/transaction.service"
import type { ConversationAgentSessionType } from "@/domains/agents/base-agent-sessions/base-agent-sessions.types"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentMessageRepository } from "@/domains/agents/shared/agent-session-messages/agent-message.repository"
import { isLLMVisibleMessage } from "@/domains/agents/shared/agent-session-messages/streaming/llm-visible-message.helper"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { PermissionService } from "@/domains/rbac/permission.service"
import { AGENT_CONVERSATION_REVIEW_PERMISSION } from "@/domains/rbac/rbac.constants"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationDatasetRepository } from "../datasets/evaluation-conversation-dataset.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationDatasetRecordRepository } from "../datasets/records/evaluation-conversation-dataset-record.repository"
import type { EvaluationConversationDatasetRecordOrigin } from "../datasets/records/evaluation-conversation-dataset-record.types"
import type {
  TestCaseAnswerContext,
  TestCaseAnsweringRevision,
} from "./evaluation-conversation-test-case-llm.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { EvaluationConversationTestCaseLlmService } from "./evaluation-conversation-test-case-llm.service"

/** The answer being saved, the conversation that led to it, and where its LLM calls run. */
type SavedAnswer = TestCaseAnswerContext & {
  agentSettings: TestCaseAnsweringRevision
  agentSessionId: string
  /** User turns before the last one. */
  earlierTurnCount: number
}

/** The caller and the answer they start from. */
type AnswerReference = {
  connectScope: RequiredConnectScope
  userId: string
  agentMessageId: string
  /**
   * The session the caller already checked the person may read, as a campaign's reviewer reads a
   * tester's: the answer must be one of its messages, and no other right is looked at.
   */
  authorizedSessionId?: string
}

/** The origin of a record saved from an answer, by the type of the answer's conversation. */
const ORIGIN_BY_SESSION_TYPE = {
  live: "desk",
  playground: "playground",
  review_campaign_tester: "review_campaign",
} as const satisfies Record<ConversationAgentSessionType, EvaluationConversationDatasetRecordOrigin>

/** A draft, with the session whose conversation it read, for the activity journal. */
type DraftFromConversation<T> = { draft: T; agentSessionId: string }

/**
 * Saves an agent answer as a test case of a conversation dataset: drafts the input that should
 * lead to it and, for a bad answer, the expected output, then writes the record.
 *
 * Drafting reads the conversation behind the answer. The caller's own conversations are open to
 * them; anyone else's only to a safety reviewer of the agent, as on the conversation review page.
 * A route that checked the right to a session itself names it (`authorizedSessionId`).
 * Each draft names the session it read, so the route can log it as the review page does.
 */
@Injectable()
export class EvaluationConversationTestCasesService {
  constructor(
    private readonly agentMessageRepository: AgentMessageRepository,
    private readonly datasetRepository: EvaluationConversationDatasetRepository,
    private readonly recordRepository: EvaluationConversationDatasetRecordRepository,
    private readonly testCaseLlmService: EvaluationConversationTestCaseLlmService,
    private readonly permissionService: PermissionService,
    private readonly transactionService: TransactionService,
  ) {}

  /**
   * The input in the requested mode, or with none, the conversation when the answer has earlier
   * turns. An answer to the first message has nothing to carry over, so its input is that message.
   */
  async draftInput({
    inputMode,
    ...answerReference
  }: AnswerReference & {
    inputMode: EvaluationConversationTestCaseInputMode | null
  }): Promise<DraftFromConversation<EvaluationConversationTestCaseInputDraftDto>> {
    const { connectScope } = answerReference
    const savedAnswer = await this.loadSavedAnswer(answerReference)
    const { lastUserMessage, earlierTurnCount, agentSessionId } = savedAnswer
    const resolvedMode = earlierTurnCount === 0 ? "lastMessage" : (inputMode ?? "conversation")
    const input =
      resolvedMode === "lastMessage"
        ? lastUserMessage
        : await this.testCaseLlmService.draftStandaloneQuestion(
            toLlmScope(connectScope, savedAnswer),
            savedAnswer,
          )
    return {
      draft: { inputMode: resolvedMode, input, lastUserMessage, earlierTurnCount },
      agentSessionId,
    }
  }

  async draftExpectedOutput({
    comment,
    ...answerReference
  }: AnswerReference & { comment: string }): Promise<DraftFromConversation<string>> {
    if (!comment.trim()) {
      throw new UnprocessableEntityException("Say what is wrong with the answer")
    }
    const savedAnswer = await this.loadSavedAnswer(answerReference)
    const draft = await this.testCaseLlmService.draftExpectedOutput(
      toLlmScope(answerReference.connectScope, savedAnswer),
      savedAnswer,
      comment.trim(),
    )
    return { draft, agentSessionId: savedAnswer.agentSessionId }
  }

  async anonymize({
    text,
    ...answerReference
  }: AnswerReference & { text: string }): Promise<DraftFromConversation<string>> {
    if (!text.trim()) {
      throw new UnprocessableEntityException("The text to anonymize is empty")
    }
    const savedAnswer = await this.loadSavedAnswer(answerReference)
    const draft = await this.testCaseLlmService.anonymize(
      toLlmScope(answerReference.connectScope, savedAnswer),
      text,
    )
    return { draft, agentSessionId: savedAnswer.agentSessionId }
  }

  /**
   * Writes the record, in a new dataset when `datasetId` is null. Its origin comes from the
   * conversation of the answer it was saved from: none without `agentMessageId`, which a page
   * opened before the origins does not send, or when the answer is gone or not theirs to read. A
   * caller who knows the origin gives it instead, and no message is read.
   */
  async createTestCase({
    connectScope,
    userId,
    agentMessageId,
    origin: givenOrigin,
    datasetId,
    newDatasetName,
    input,
    expectedOutput,
    comment,
  }: {
    connectScope: RequiredConnectScope
    userId: string
    agentMessageId: string | null
    origin?: EvaluationConversationDatasetRecordOrigin
    datasetId: string | null
    newDatasetName: string | null
    input: string
    expectedOutput: string
    comment: string | null
  }): Promise<EvaluationConversationTestCaseDto> {
    if (!input.trim()) {
      throw new UnprocessableEntityException("Record input is required")
    }
    if (!expectedOutput.trim()) {
      throw new UnprocessableEntityException("Record expected output is required")
    }
    if (datasetId === null && !newDatasetName?.trim()) {
      throw new UnprocessableEntityException("Dataset name is required")
    }

    const origin =
      givenOrigin ??
      (agentMessageId === null
        ? null
        : await this.originOf({ connectScope, userId, agentMessageId }))

    return this.transactionService.run(async () => {
      const dataset =
        datasetId === null
          ? await this.datasetRepository.createDataset(connectScope, newDatasetName?.trim() ?? "")
          : await this.datasetRepository.findOne(connectScope, datasetId)
      if (!dataset) {
        throw new NotFoundException(`Evaluation dataset with id ${datasetId} not found`)
      }
      const record = await this.recordRepository.createRecord(connectScope, {
        evaluationConversationDatasetId: dataset.id,
        input,
        expectedOutput,
        comment: comment?.trim() || null,
        origin,
      })
      return { datasetId: dataset.id, recordId: record.id }
    })
  }

  /**
   * The conversation may be purged since the draft: its type stays, which is all this reads. It may
   * be deleted too, which takes nothing from the texts the person reviewed: the origin is unknown.
   */
  private async originOf(
    answerReference: AnswerReference,
  ): Promise<EvaluationConversationDatasetRecordOrigin | null> {
    const answer = await this.findReadableAnswer(answerReference)
    return answer && ORIGIN_BY_SESSION_TYPE[answer.session.type]
  }

  /**
   * An agent answer of a conversation the caller may read. Someone else's conversation answers like
   * a missing one, so its existence does not leak.
   */
  private async findReadableAnswer({
    connectScope,
    userId,
    agentMessageId,
    authorizedSessionId,
  }: AnswerReference) {
    const message = await this.agentMessageRepository.findWithSession(connectScope, agentMessageId)
    const session = message?.conversationAgentSession
    if (!message || !session || message.role !== "assistant") return null
    const canRead =
      authorizedSessionId === undefined
        ? await this.canReadConversation({
            userId,
            ownerId: session.userId,
            agentId: session.agentId,
          })
        : session.id === authorizedSessionId
    return canRead ? { message, session } : null
  }

  private async loadSavedAnswer(answerReference: AnswerReference): Promise<SavedAnswer> {
    const { connectScope, agentMessageId } = answerReference
    const readableAnswer = await this.findReadableAnswer(answerReference)
    if (!readableAnswer) {
      throw new NotFoundException(`Agent answer with id ${agentMessageId} not found`)
    }
    const { message } = readableAnswer
    // A failed, interrupted or purged answer has nothing to keep.
    if (!isLLMVisibleMessage(message)) {
      throw new UnprocessableEntityException("This answer has no content to save as a test case")
    }

    const earlierMessages = await this.agentMessageRepository.findEarlierMessages(
      connectScope,
      message,
    )
    const conversation = earlierMessages
      .filter(isLLMVisibleMessage)
      .map(({ role, content }) => ({ role, content }))
    const userTurns = conversation.filter((turn) => turn.role === "user")
    const lastUserTurn = userTurns.at(-1)
    if (!lastUserTurn) {
      throw new UnprocessableEntityException("No user message leads to this answer")
    }
    return {
      conversation,
      lastUserMessage: lastUserTurn.content,
      answer: message.content,
      agentSettings: {
        agentId: message.agentSettings.agentId,
        revision: message.agentSettings.revision,
        model: message.agentSettings.model,
      },
      agentSessionId: message.sessionId,
      earlierTurnCount: userTurns.length - 1,
    }
  }

  private async canReadConversation({
    userId,
    ownerId,
    agentId,
  }: {
    userId: string
    ownerId: string
    agentId: string
  }): Promise<boolean> {
    if (ownerId === userId) return true
    return this.permissionService.has(userId, AGENT_CONVERSATION_REVIEW_PERMISSION, {
      type: "agent",
      id: agentId,
    })
  }
}

function toLlmScope(connectScope: RequiredConnectScope, savedAnswer: SavedAnswer) {
  return {
    agentSettings: savedAnswer.agentSettings,
    agentSessionId: savedAnswer.agentSessionId,
    connectScope,
  }
}
