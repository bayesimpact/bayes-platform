import type { RequestPayload, ResponseData, SuccessResponseDTO } from "../../../generic"
import { defineRoute } from "../../../helpers"
import type { BaseAgentSessionTypeDto } from "../../conversation-agent-sessions/conversation-agent-sessions.dto"
import type {
  AgentSessionMcpAppHtmlDto,
  AgentSessionMessageDto,
  PresignAgentSessionMessageAttachmentDocumentRequestDto,
  PresignAgentSessionMessageAttachmentDocumentResponseDto,
  ReportAgentSessionMcpAppFailureRequestDto,
} from "./agent-session-messages.dto"

// Streaming responses are sent as text/event-stream (SSE) and do not follow the usual ResponseData<T> shape.
// We still define a route for path/method typing. The response type is treated as unknown by clients.
export type AgentSessionStreamResponse = unknown

const agentSessionsPath =
  "organizations/:organizationId/projects/:projectId/agents/:agentId/agent-sessions"

/**
 * The Desk serves the messages of its sessions under `desk/`, and Evaluation those of a review
 * campaign tester under `eval/`. Only the playground is left here.
 */
function defineAgentSessionMessagesRoutes(type: BaseAgentSessionTypeDto) {
  const sessionPath = `${agentSessionsPath}/${type}/:agentSessionId`
  const prefix = `${sessionPath}/messages`

  return {
    getAll: defineRoute<ResponseData<AgentSessionMessageDto[]>>({
      method: "post",
      path: prefix,
    }),
    /**
     * Current HTML of every MCP App card the session's replies point at. Reading it means
     * connecting to each MCP server, so it is separate from `getAll` and loaded once the
     * transcript is already on screen.
     */
    getMcpAppHtml: defineRoute<ResponseData<AgentSessionMcpAppHtmlDto[]>>({
      method: "post",
      path: `${prefix}/mcp-app-html`,
    }),
    /**
     * Tells the API that the card of an MCP App could not render in the person's browser. The
     * Studio sends it through `reportMcpAppFailure` of `@bayes-platform/chat-contracts`, at this
     * path. Declared before `getOne`, whose `:messageId` would take this path.
     *
     * Temporary: the API only logs the report. Once the frontends have an error tracker, the
     * browser sends the failure to it and this route goes away.
     */
    reportMcpAppFailure: defineRoute<
      ResponseData<SuccessResponseDTO>,
      RequestPayload<ReportAgentSessionMcpAppFailureRequestDto>
    >({
      method: "post",
      path: `${prefix}/mcp-app-failures`,
    }),
    getOne: defineRoute<ResponseData<AgentSessionMessageDto>>({
      method: "post",
      path: `${prefix}/:messageId`,
    }),
    presignAttachmentDocument: defineRoute<
      ResponseData<PresignAgentSessionMessageAttachmentDocumentResponseDto>,
      RequestPayload<PresignAgentSessionMessageAttachmentDocumentRequestDto>
    >({
      method: "post",
      path: `${prefix}/attachment-document/presign`,
    }),
    getAttachmentDocumentTemporaryUrl: defineRoute<ResponseData<{ url: string }>>({
      method: "post",
      path: `${prefix}/attachment-document/:attachmentDocumentId/temporary-url`,
    }),
    stream: defineRoute<
      ResponseData<AgentSessionStreamResponse>,
      RequestPayload<{
        content: string
        attachmentDocumentId?: string
        /**
         * Settings revision the answer must run with. Playground sessions only: a live session
         * that sends one is rejected rather than silently ignored, so a caller can never believe
         * it tested a draft in production. Omitted, a playground session runs the latest revision
         * including the draft and a live session runs the latest published one.
         */
        agentSettingsRevision?: number
      }>
    >({
      method: "post",
      // Not under `messages/`: `getOne` is `POST messages/:messageId`, which would take
      // `messages/stream` for a message id when its controller registers first.
      path: `${sessionPath}/stream`,
    }),
  }
}

export const AgentSessionMessagesRoutes = {
  playground: defineAgentSessionMessagesRoutes("playground"),
}
