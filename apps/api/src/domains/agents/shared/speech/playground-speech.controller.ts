import { StudioConversationsRoutes } from "@bayes-platform/studio-contracts"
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
import {
  AGENT_CONVERSATION_SESSION_PLAYGROUND_CREATE_PERMISSION,
  AGENT_CONVERSATION_SESSION_PLAYGROUND_READ_PERMISSION,
} from "@/domains/rbac/rbac.constants"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentVoiceService } from "./agent-voice.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { DictationService } from "./dictation.service"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ReplySpeechService } from "./reply-speech.service"

const Routes = StudioConversationsRoutes

/**
 * The voice of a playground conversation, which belongs to the Studio: the dictation of a message
 * and the reading aloud of a reply. Each route takes the settings revision the playground runs,
 * as its replies do, so the voice follows the version the person chose; without one, the agent's
 * newest settings, its draft first. The `agent.conversation.session.playground.*` keys keep them
 * to project owners and admins.
 */
@Controller()
export class PlaygroundSpeechController {
  constructor(
    private readonly dictationService: DictationService,
    private readonly replySpeechService: ReplySpeechService,
    private readonly agentVoiceService: AgentVoiceService,
  ) {}

  @SchemaRoute(Routes.getSpeechAvailabilityAtRevision, {
    permission: { key: AGENT_CONVERSATION_SESSION_PLAYGROUND_READ_PERMISSION, on: "agent" },
    context: ["organization", "project", "agent"],
    status: HttpStatus.OK,
  })
  async getSpeechAvailability(
    @Req() request: EndpointRequestWithAgent,
    @RouteInput()
    { query }: SchemaRouteInput<typeof Routes.getSpeechAvailabilityAtRevision>,
  ): Promise<SchemaRouteResponse<typeof Routes.getSpeechAvailabilityAtRevision>> {
    const data = await this.agentVoiceService.getAvailability({
      connectScope: getRequiredConnectScope(request),
      agentId: request.agent.id,
      playground: { revision: query.agentSettingsRevision },
    })
    return { data }
  }

  @SchemaRoute(Routes.presignSpeechAtRevision, {
    permission: { key: AGENT_CONVERSATION_SESSION_PLAYGROUND_CREATE_PERMISSION, on: "agent" },
    context: ["organization", "project", "agent"],
    status: HttpStatus.CREATED,
  })
  async presignSpeech(
    @Req() request: EndpointRequestWithAgent,
    @RouteInput()
    { query, payload }: SchemaRouteInput<typeof Routes.presignSpeechAtRevision>,
  ): Promise<SchemaRouteResponse<typeof Routes.presignSpeechAtRevision>> {
    const data = await this.dictationService.presign({
      connectScope: getRequiredConnectScope(request),
      agentId: request.agent.id,
      userId: request.user.id,
      playground: { revision: query.agentSettingsRevision },
      mimeType: payload.mimeType,
      size: payload.size,
    })
    return { data }
  }

  @SchemaRoute(Routes.transcribeSpeechAtRevision, {
    permission: { key: AGENT_CONVERSATION_SESSION_PLAYGROUND_CREATE_PERMISSION, on: "agent" },
    context: ["organization", "project", "agent"],
    status: HttpStatus.OK,
  })
  async transcribeSpeech(
    @Req() request: EndpointRequestWithAgent,
    @RouteInput()
    { params, query, payload }: SchemaRouteInput<typeof Routes.transcribeSpeechAtRevision>,
  ): Promise<SchemaRouteResponse<typeof Routes.transcribeSpeechAtRevision>> {
    const text = await this.dictationService.transcribe({
      connectScope: getRequiredConnectScope(request),
      agentId: request.agent.id,
      userId: request.user.id,
      playground: { revision: query.agentSettingsRevision },
      speechDocumentId: params.speechDocumentId,
      language: payload.language,
    })
    return { data: { text } }
  }

  @SchemaRoute(Routes.getReplySpeechUrlAtRevision, {
    permission: { key: AGENT_CONVERSATION_SESSION_PLAYGROUND_READ_PERMISSION, on: "agent" },
    context: ["organization", "project", "agent", "agentSession"],
    status: HttpStatus.OK,
  })
  async getReplySpeechUrl(
    @Req() request: EndpointRequestWithConversationAgentSession,
    @RouteInput()
    { params, query, payload }: SchemaRouteInput<typeof Routes.getReplySpeechUrlAtRevision>,
  ): Promise<SchemaRouteResponse<typeof Routes.getReplySpeechUrlAtRevision>> {
    // A playground route serves playground conversations only: a session of another type answers 404.
    if (request.agentSession.type !== "playground") throw new NotFoundException()
    const url = await this.replySpeechService.getUrl({
      connectScope: getRequiredConnectScope(request),
      agentId: request.agent.id,
      userId: request.user.id,
      agentSessionId: request.agentSession.id,
      agentMessageId: params.agentMessageId,
      language: payload.language,
      playground: { revision: query.agentSettingsRevision },
    })
    return { data: { url } }
  }
}
