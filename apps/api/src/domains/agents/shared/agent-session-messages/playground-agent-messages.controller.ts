import {
  AgentSessionMessagesRoutes,
  presignAgentSessionMessageAttachmentDocumentSchema,
  reportAgentSessionMcpAppFailureSchema,
} from "@bayes-platform/api-contracts"
import { Body, Controller, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from "@nestjs/common"
import type { EndpointRequestWithAgentSession } from "@/common/context/request.interface"
import { RequireContext } from "@/common/context/require-context.decorator"
import { ResourceContextGuard } from "@/common/context/resource-context.guard"
import { ZodValidationPipe } from "@/common/zod-validation-pipe"
import type { ConversationAgentSession } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.entity"
import { JwtAuthGuard } from "@/domains/auth/jwt-auth.guard"
import { CheckPermission } from "@/domains/rbac/check-permission.decorator"
import { CheckPermissionGuard } from "@/domains/rbac/check-permission.guard"
import {
  AGENT_CONVERSATION_SESSION_PLAYGROUND_CREATE_PERMISSION,
  AGENT_CONVERSATION_SESSION_PLAYGROUND_READ_PERMISSION,
} from "@/domains/rbac/rbac.constants"
import { UserGuard } from "@/domains/users/user.guard"
import { AgentMessagesController } from "./agent-messages.controller"

const Routes = AgentSessionMessagesRoutes.playground

/**
 * Messages of playground sessions, which belong to Studio. The
 * `agent.conversation.session.playground.*` keys keep them to project owners and admins.
 */
@UseGuards(JwtAuthGuard, UserGuard, ResourceContextGuard, CheckPermissionGuard)
@RequireContext("organization", "project", "agent", "agentSession")
@Controller()
export class PlaygroundAgentMessagesController extends AgentMessagesController {
  protected readonly type = "playground"

  @Post(Routes.getAll.path)
  @CheckPermission(AGENT_CONVERSATION_SESSION_PLAYGROUND_READ_PERMISSION, "agent")
  getAll(
    @Req() request: EndpointRequestWithAgentSession<ConversationAgentSession>,
  ): Promise<typeof Routes.getAll.response> {
    return this.handleGetAll(request)
  }

  @Post(Routes.getMcpAppHtml.path)
  @CheckPermission(AGENT_CONVERSATION_SESSION_PLAYGROUND_READ_PERMISSION, "agent")
  getMcpAppHtml(
    @Req() request: EndpointRequestWithAgentSession<ConversationAgentSession>,
  ): Promise<typeof Routes.getMcpAppHtml.response> {
    return this.handleGetMcpAppHtml(request)
  }

  /** Whoever reads the session saw the card fail: the report asks no more than reading. */
  @Post(Routes.reportMcpAppFailure.path)
  @CheckPermission(AGENT_CONVERSATION_SESSION_PLAYGROUND_READ_PERMISSION, "agent")
  reportMcpAppFailure(
    @Req() request: EndpointRequestWithAgentSession<ConversationAgentSession>,
    @Body(new ZodValidationPipe(reportAgentSessionMcpAppFailureSchema))
    { payload }: typeof Routes.reportMcpAppFailure.request,
  ): Promise<typeof Routes.reportMcpAppFailure.response> {
    return this.handleReportMcpAppFailure(request, payload)
  }

  @Post(Routes.getOne.path)
  @CheckPermission(AGENT_CONVERSATION_SESSION_PLAYGROUND_READ_PERMISSION, "agent")
  getOne(
    @Req() request: EndpointRequestWithAgentSession<ConversationAgentSession>,
    @Param("messageId") messageId: string,
  ): Promise<typeof Routes.getOne.response> {
    return this.handleGetOne(request, messageId)
  }

  @Post(Routes.presignAttachmentDocument.path)
  @CheckPermission(AGENT_CONVERSATION_SESSION_PLAYGROUND_CREATE_PERMISSION, "agent")
  @HttpCode(HttpStatus.CREATED)
  presignAttachmentDocument(
    @Req() request: EndpointRequestWithAgentSession<ConversationAgentSession>,
    @Body(new ZodValidationPipe(presignAgentSessionMessageAttachmentDocumentSchema))
    { payload }: typeof Routes.presignAttachmentDocument.request,
  ): Promise<typeof Routes.presignAttachmentDocument.response> {
    return this.handlePresignAttachmentDocument(request, payload)
  }

  @Post(Routes.getAttachmentDocumentTemporaryUrl.path)
  @CheckPermission(AGENT_CONVERSATION_SESSION_PLAYGROUND_READ_PERMISSION, "agent")
  getAttachmentDocumentTemporaryUrl(
    @Req() request: EndpointRequestWithAgentSession<ConversationAgentSession>,
    @Param("attachmentDocumentId") attachmentDocumentId: string,
  ): Promise<typeof Routes.getAttachmentDocumentTemporaryUrl.response> {
    return this.handleGetAttachmentDocumentTemporaryUrl(request, attachmentDocumentId)
  }
}
