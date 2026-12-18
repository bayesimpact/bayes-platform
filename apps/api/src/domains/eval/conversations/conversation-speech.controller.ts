import { EvalConversationsRoutes } from "@bayes-platform/eval-contracts"
import { Controller, ForbiddenException, HttpStatus, Req } from "@nestjs/common"
import type { EndpointRequestWithAgent } from "@/common/context/request.interface"
import { getRequiredConnectScope } from "@/common/context/request-context.helpers"
import { AUTH_ERRORS } from "@/common/errors/auth-errors"
import { RouteInput } from "@/common/schema-route/route-input.decorator"
import { SchemaRoute } from "@/common/schema-route/schema-route.decorator"
import type {
  SchemaRouteInput,
  SchemaRouteResponse,
} from "@/common/schema-route/schema-route.types"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentVoiceService } from "@/domains/agents/shared/speech/agent-voice.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { DictationService } from "@/domains/agents/shared/speech/dictation.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ReplySpeechService } from "@/domains/agents/shared/speech/reply-speech.service"
import {
  REVIEW_CAMPAIGN_TESTER_SESSION_READ_PERMISSION,
  TESTER_UI_READ_PERMISSION,
} from "@/domains/rbac/rbac.constants"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ReviewCampaignMembershipsService } from "@/domains/review-campaigns/memberships/review-campaign-memberships.service"
import { assertReviewCampaignIsActive } from "@/domains/review-campaigns/review-campaign-status"
import {
  assertTesterSession,
  type EndpointRequestWithTesterSession,
  TESTER_SESSION_CONTEXT,
} from "./conversation.mappers"

/**
 * The voice of a tester's conversation: the dictation of a message, under the agent, and the
 * reading aloud of a reply, under its session. A tester holds keys on campaigns, not on agents:
 * the project key of the tester app opens the dictation routes, then the tester must test an
 * active campaign of that agent.
 */
@Controller()
export class EvalConversationSpeechController {
  constructor(
    private readonly dictationService: DictationService,
    private readonly replySpeechService: ReplySpeechService,
    private readonly reviewCampaignMembershipsService: ReviewCampaignMembershipsService,
    private readonly agentVoiceService: AgentVoiceService,
  ) {}

  @SchemaRoute(EvalConversationsRoutes.getSpeechAvailability, {
    permission: { key: TESTER_UI_READ_PERMISSION, on: "project" },
    context: ["organization", "project", "agent"],
    status: HttpStatus.OK,
  })
  async getSpeechAvailability(
    @Req() request: EndpointRequestWithAgent,
  ): Promise<SchemaRouteResponse<typeof EvalConversationsRoutes.getSpeechAvailability>> {
    // Two flags of the agent's voice, nothing of its conversations: no campaign check needed.
    const data = await this.agentVoiceService.getAvailability({
      connectScope: getRequiredConnectScope(request),
      agentId: request.agent.id,
    })
    return { data }
  }

  @SchemaRoute(EvalConversationsRoutes.presignSpeech, {
    permission: { key: TESTER_UI_READ_PERMISSION, on: "project" },
    context: ["organization", "project", "agent"],
    status: HttpStatus.CREATED,
  })
  async presignSpeech(
    @Req() request: EndpointRequestWithAgent,
    @RouteInput() { payload }: SchemaRouteInput<typeof EvalConversationsRoutes.presignSpeech>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationsRoutes.presignSpeech>> {
    await this.assertTestsTheAgent(request)
    const data = await this.dictationService.presign({
      connectScope: getRequiredConnectScope(request),
      agentId: request.agent.id,
      userId: request.user.id,
      mimeType: payload.mimeType,
      size: payload.size,
    })
    return { data }
  }

  @SchemaRoute(EvalConversationsRoutes.transcribeSpeech, {
    permission: { key: TESTER_UI_READ_PERMISSION, on: "project" },
    context: ["organization", "project", "agent"],
    status: HttpStatus.OK,
  })
  async transcribeSpeech(
    @Req() request: EndpointRequestWithAgent,
    @RouteInput()
    { params, payload }: SchemaRouteInput<typeof EvalConversationsRoutes.transcribeSpeech>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationsRoutes.transcribeSpeech>> {
    await this.assertTestsTheAgent(request)
    const text = await this.dictationService.transcribe({
      connectScope: getRequiredConnectScope(request),
      agentId: request.agent.id,
      userId: request.user.id,
      speechDocumentId: params.speechDocumentId,
      language: payload.language,
    })
    return { data: { text } }
  }

  @SchemaRoute(EvalConversationsRoutes.getReplySpeechUrl, {
    permission: { key: REVIEW_CAMPAIGN_TESTER_SESSION_READ_PERMISSION, on: "review_campaign" },
    context: [...TESTER_SESSION_CONTEXT],
    status: HttpStatus.OK,
  })
  async getReplySpeechUrl(
    @Req() request: EndpointRequestWithTesterSession,
    @RouteInput()
    { params, payload }: SchemaRouteInput<typeof EvalConversationsRoutes.getReplySpeechUrl>,
  ): Promise<SchemaRouteResponse<typeof EvalConversationsRoutes.getReplySpeechUrl>> {
    assertReviewCampaignIsActive(request.reviewCampaign)
    assertTesterSession(request)
    const url = await this.replySpeechService.getUrl({
      connectScope: getRequiredConnectScope(request),
      agentId: request.agent.id,
      userId: request.user.id,
      agentSessionId: request.agentSession.id,
      agentMessageId: params.agentMessageId,
      language: payload.language,
    })
    return { data: { url } }
  }

  /** The caller tests an active campaign of the route's agent; another campaign gives nothing. */
  private async assertTestsTheAgent(request: EndpointRequestWithAgent): Promise<void> {
    const campaigns = await this.reviewCampaignMembershipsService.listCampaignsForUser(
      request.user.id,
      "tester",
    )
    const testsTheAgent = campaigns.some(
      (campaign) => campaign.agentId === request.agent.id && campaign.status === "active",
    )
    if (!testsTheAgent) throw new ForbiddenException(AUTH_ERRORS.UNAUTHORIZED_RESOURCE)
  }
}
