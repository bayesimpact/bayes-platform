import { DeskConversationsRoutes } from "@bayes-platform/desk-contracts"
import { Controller, HttpStatus, NotFoundException, Req } from "@nestjs/common"
import type {
  EndpointRequestWithAgent,
  EndpointRequestWithConversationAgentSession,
} from "@/common/context/request.interface"
import { getRequiredConnectScope } from "@/common/context/request-context.helpers"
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
  AGENT_CONVERSATION_SESSION_CREATE_PERMISSION,
  AGENT_CONVERSATION_SESSION_READ_PERMISSION,
} from "@/domains/rbac/rbac.constants"

/**
 * The voice of a live conversation: the dictation of a message, under the agent since the first
 * message of a conversation is dictated too, and the reading aloud of a reply, under its
 * conversation. Dictating takes the key of starting a conversation with the agent.
 */
@Controller()
export class DeskConversationSpeechController {
  constructor(
    private readonly dictationService: DictationService,
    private readonly replySpeechService: ReplySpeechService,
    private readonly agentVoiceService: AgentVoiceService,
  ) {}

  @SchemaRoute(DeskConversationsRoutes.getSpeechAvailability, {
    permission: { key: AGENT_CONVERSATION_SESSION_READ_PERMISSION, on: "agent" },
    context: ["organization", "project", "agent"],
    status: HttpStatus.OK,
  })
  async getSpeechAvailability(
    @Req() request: EndpointRequestWithAgent,
  ): Promise<SchemaRouteResponse<typeof DeskConversationsRoutes.getSpeechAvailability>> {
    const data = await this.agentVoiceService.getAvailability({
      connectScope: getRequiredConnectScope(request),
      agentId: request.agent.id,
    })
    return { data }
  }

  @SchemaRoute(DeskConversationsRoutes.presignSpeech, {
    permission: { key: AGENT_CONVERSATION_SESSION_CREATE_PERMISSION, on: "agent" },
    context: ["organization", "project", "agent"],
    status: HttpStatus.CREATED,
  })
  async presignSpeech(
    @Req() request: EndpointRequestWithAgent,
    @RouteInput() { payload }: SchemaRouteInput<typeof DeskConversationsRoutes.presignSpeech>,
  ): Promise<SchemaRouteResponse<typeof DeskConversationsRoutes.presignSpeech>> {
    const data = await this.dictationService.presign({
      connectScope: getRequiredConnectScope(request),
      agentId: request.agent.id,
      userId: request.user.id,
      mimeType: payload.mimeType,
      size: payload.size,
    })
    return { data }
  }

  @SchemaRoute(DeskConversationsRoutes.transcribeSpeech, {
    permission: { key: AGENT_CONVERSATION_SESSION_CREATE_PERMISSION, on: "agent" },
    context: ["organization", "project", "agent"],
    status: HttpStatus.OK,
  })
  async transcribeSpeech(
    @Req() request: EndpointRequestWithAgent,
    @RouteInput()
    { params, payload }: SchemaRouteInput<typeof DeskConversationsRoutes.transcribeSpeech>,
  ): Promise<SchemaRouteResponse<typeof DeskConversationsRoutes.transcribeSpeech>> {
    const text = await this.dictationService.transcribe({
      connectScope: getRequiredConnectScope(request),
      agentId: request.agent.id,
      userId: request.user.id,
      speechDocumentId: params.speechDocumentId,
      language: payload.language,
    })
    return { data: { text } }
  }

  @SchemaRoute(DeskConversationsRoutes.getReplySpeechUrl, {
    permission: { key: AGENT_CONVERSATION_SESSION_READ_PERMISSION, on: "agent" },
    context: ["organization", "project", "agent", "agentSession"],
    status: HttpStatus.OK,
  })
  async getReplySpeechUrl(
    @Req() request: EndpointRequestWithConversationAgentSession,
    @RouteInput()
    { params, payload }: SchemaRouteInput<typeof DeskConversationsRoutes.getReplySpeechUrl>,
  ): Promise<SchemaRouteResponse<typeof DeskConversationsRoutes.getReplySpeechUrl>> {
    // A Desk route serves live conversations only: a session of another type answers 404.
    if (request.agentSession.type !== "live") throw new NotFoundException()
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
}
