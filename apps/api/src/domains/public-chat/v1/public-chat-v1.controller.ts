import type { StreamEvent, StreamEventPayload } from "@bayes-platform/api-contracts"
import { PublicChatRoutes } from "@bayes-platform/api-contracts"
import type { MessageEvent } from "@nestjs/common"
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Logger,
  Post,
  Query,
  Req,
  RequestMethod,
  Sse,
  UseGuards,
} from "@nestjs/common"
import { Observable } from "rxjs"
import { loggableErrorStack } from "@/common/logger/loggable-error"
import { toMcpAppHtmlDtos } from "@/domains/agents/shared/agent-session-messages/agent-message.helpers"
import { EmbedTokenGuard } from "../guards/embed-token.guard"
import { PublicSessionTokenGuard } from "../guards/public-session-token.guard"
import type { PublicAgentSession } from "../public-agent-sessions/public-agent-session.entity"
import { PublicChatController } from "../public-chat.controller"
import type { PublicChatRequest, PublicChatSessionRequest } from "../public-chat.request"
import {
  toCreatePublicSessionResponseDto,
  toEmbedPublicConfigDto,
  toPublicAgentSessionDto,
} from "./public-chat-v1.mappers"

/**
 * Public chat API v1 at `/public/v1/agents/:embedToken/...`, a versioned contract with
 * external integrators (`docs/public-api-contract.md`). New integrations use these paths.
 *
 * The unprefixed paths that predate versioning are served by `legacy/`, which has its own
 * controller and its own mappers and is frozen on its pre-versioning shape. Nothing is
 * shared but the injected service, so what is added here never reaches them.
 *
 * Before adding a `v2/` folder, follow "Shipping a new major version" in
 * `docs/public-api-contract.md`: the DTOs and route definitions must be split per major in
 * `api-contracts` first, or the new mappers will silently change what v1 serves.
 */
@UseGuards(EmbedTokenGuard)
@Controller()
export class PublicChatV1Controller extends PublicChatController {
  private readonly logger = new Logger(PublicChatV1Controller.name)

  @Get(PublicChatRoutes.getConfig.path)
  getConfig(@Req() request: PublicChatRequest): typeof PublicChatRoutes.getConfig.response {
    return { data: toEmbedPublicConfigDto(request.embedConfig) }
  }

  @Post(PublicChatRoutes.createSession.path)
  async createSession(
    @Req() request: PublicChatRequest,
    @Body() body: typeof PublicChatRoutes.createSession.request,
  ): Promise<typeof PublicChatRoutes.createSession.response> {
    const { session, sessionToken } = await this.publicChatService.createSession(
      request.embedConfig,
      body.payload?.externalVisitorId,
      body.payload?.variables,
      typeof body.payload?.locale === "string" ? body.payload.locale : undefined,
    )
    return { data: toCreatePublicSessionResponseDto(session, sessionToken) }
  }

  @UseGuards(PublicSessionTokenGuard)
  @Get(PublicChatRoutes.getSession.path)
  async getSession(
    @Req() request: PublicChatSessionRequest,
  ): Promise<typeof PublicChatRoutes.getSession.response> {
    const { session, messages } = await this.publicChatService.getSession(request.publicSession)
    return { data: toPublicAgentSessionDto(session, messages) }
  }

  @UseGuards(PublicSessionTokenGuard)
  @Get(PublicChatRoutes.getMcpAppHtml.path)
  async getMcpAppHtml(
    @Req() request: PublicChatSessionRequest,
  ): Promise<typeof PublicChatRoutes.getMcpAppHtml.response> {
    const htmlByKey = await this.publicChatService.getMcpAppHtml(request.publicSession)
    return { data: toMcpAppHtmlDtos(htmlByKey) }
  }

  /** Deprecated since 1.3 in favour of `streamReply`, which keeps the message out of the URL. */
  @UseGuards(PublicSessionTokenGuard)
  @Sse(PublicChatRoutes.streamMessages.path, { method: RequestMethod.GET })
  streamMessages(
    @Req() request: PublicChatSessionRequest,
    @Query("q") query: string,
  ): Observable<MessageEvent> {
    return this.buildStream(request.publicSession, () => parseStreamQuery(query))
  }

  @UseGuards(PublicSessionTokenGuard)
  @Sse(PublicChatRoutes.streamReply.path, { method: RequestMethod.POST })
  @HttpCode(HttpStatus.OK)
  streamReply(
    @Req() request: PublicChatSessionRequest,
    @Body() body: unknown,
  ): Observable<MessageEvent> {
    return this.buildStream(request.publicSession, () => parseStreamBody(body))
  }

  /**
   * Every failure reaches the client inside the stream. The response is already
   * `text/event-stream` when the payload is parsed, so a rejected payload, a missing agent
   * or a failed generation is one `{ type: "error" }` event, then the end of the stream:
   * never a JSON error, never a bare `event: error` frame. This is part of the public
   * contract. The generation layer emits its own error event before throwing, which is
   * not doubled here.
   */
  private buildStream(
    publicSession: PublicAgentSession,
    readRequest: () => StreamRequest,
  ): Observable<StreamEvent> {
    return new Observable<StreamEvent>((subscriber) => {
      let messageId = ""
      let lastEventType: StreamEventPayload["type"] | undefined
      const forward = (event: StreamEvent) => {
        const payload = JSON.parse(String(event.data)) as StreamEventPayload
        lastEventType = payload.type
        if (payload.type === "start") messageId = payload.messageId
        subscriber.next(event)
      }
      const fail = (error: unknown) => {
        if (lastEventType !== "error") {
          subscriber.next(
            toStreamEvent({
              type: "error",
              messageId,
              error: this.publicErrorMessage(error, publicSession),
            }),
          )
        }
        subscriber.complete()
      }

      let streamRequest: StreamRequest
      try {
        streamRequest = readRequest()
      } catch (error) {
        fail(error)
        return
      }
      void (async () => {
        try {
          const events = this.publicChatService.streamResponse(
            publicSession,
            streamRequest.content,
            forward,
            { inlineCitations: streamRequest.citations === "inline" },
          )
          for await (const event of events) forward(event)
          subscriber.complete()
        } catch (error) {
          fail(error)
        }
      })()
    })
  }

  /** Only messages meant for a caller leave the server; anything else is logged and made generic. */
  private publicErrorMessage(error: unknown, publicSession: PublicAgentSession): string {
    if (error instanceof HttpException) return error.message
    this.logger.error("Public chat stream failed", loggableErrorStack(error, publicSession))
    return "Internal server error"
  }
}

function toStreamEvent(payload: StreamEventPayload): StreamEvent {
  return { data: JSON.stringify(payload) } as StreamEvent
}

type StreamRequest = { content: string; citations?: "inline" }

function parseStreamQuery(query: string): StreamRequest {
  let parsedQuery: typeof PublicChatRoutes.streamMessages.request
  try {
    parsedQuery = JSON.parse(query) as typeof PublicChatRoutes.streamMessages.request
  } catch {
    throw new BadRequestException("Invalid query format")
  }
  return { content: requireUserContent(parsedQuery), citations: readCitations(parsedQuery) }
}

/** The body is untyped on the wire: anything but `{ payload: { content: string } }` is refused. */
function parseStreamBody(body: unknown): StreamRequest {
  const payload = (body as { payload?: unknown } | null)?.payload
  if (typeof payload !== "object" || payload === null) {
    throw new BadRequestException("Invalid request body")
  }
  const content = (payload as { content?: unknown }).content
  if (content !== undefined && typeof content !== "string") {
    throw new BadRequestException("Invalid request body")
  }
  const request = body as typeof PublicChatRoutes.streamReply.request
  return { content: requireUserContent(request), citations: readCitations(request) }
}

/** Only `inline` changes anything; any other value is refused so a typo does not pass silently. */
function readCitations(
  request: typeof PublicChatRoutes.streamMessages.request,
): "inline" | undefined {
  const citations = (request.payload as { citations?: unknown } | undefined)?.citations
  if (citations === undefined) return undefined
  if (citations !== "inline") throw new BadRequestException("Invalid citations mode")
  return "inline"
}

function requireUserContent(request: typeof PublicChatRoutes.streamMessages.request): string {
  const userContent = request.payload?.content
  if (!userContent?.trim()) {
    throw new BadRequestException("User content must not be empty")
  }
  return userContent
}
