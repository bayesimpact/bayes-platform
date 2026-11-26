import {
  type AgentMessageFeedbackDto,
  AgentMessageFeedbackRoutes,
  createAgentMessageFeedbackSchema,
  type RequestPayload,
} from "@bayes-platform/api-contracts"
import { Body, Controller, Get, Param, Post, Req, UseGuards } from "@nestjs/common"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ConfigService } from "@nestjs/config"
import type { z } from "zod"
import type {
  EndpointRequestWithAgent,
  EndpointRequestWithProject,
} from "@/common/context/request.interface"
import { getRequiredConnectScope } from "@/common/context/request-context.helpers"
import { AddContext, RequireContext } from "@/common/context/require-context.decorator"
import { ResourceContextGuard } from "@/common/context/resource-context.guard"
import { ZodValidationPipe } from "@/common/zod-validation-pipe"
import type { Agent } from "@/domains/agents/agent.entity"
import { JwtAuthGuard } from "@/domains/auth/jwt-auth.guard"
import { CheckPermission } from "@/domains/rbac/check-permission.decorator"
import { CheckPermissionGuard } from "@/domains/rbac/check-permission.guard"
import {
  PROJECT_AGENT_MESSAGE_FEEDBACK_CREATE_PERMISSION,
  PROJECT_AGENT_MESSAGE_FEEDBACK_READ_PERMISSION,
} from "@/domains/rbac/rbac.constants"
import { UserGuard } from "@/domains/users/user.guard"
import { telemetryTraceUrl } from "@/external/llm/telemetry"
import type { AgentMessage } from "../agent-message.entity"
import type { AgentMessageFeedback } from "./agent-message-feedback.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentMessageFeedbackService } from "./agent-message-feedback.service"

@UseGuards(JwtAuthGuard, UserGuard, ResourceContextGuard, CheckPermissionGuard)
@RequireContext("organization", "project")
@Controller()
export class AgentMessageFeedbackController {
  constructor(
    private readonly configService: ConfigService,
    private readonly feedbackService: AgentMessageFeedbackService,
  ) {}

  @Post(AgentMessageFeedbackRoutes.createOne.path)
  @CheckPermission(PROJECT_AGENT_MESSAGE_FEEDBACK_CREATE_PERMISSION, "project")
  async createOne(
    @Req() request: EndpointRequestWithProject,
    @Param("agentMessageId") agentMessageId: string,
    @Body(new ZodValidationPipe(createAgentMessageFeedbackSchema))
    { payload }: RequestPayload<z.output<typeof createAgentMessageFeedbackSchema>>,
  ): Promise<typeof AgentMessageFeedbackRoutes.createOne.response> {
    const user = request.user

    await this.feedbackService.createFeedback({
      connectScope: getRequiredConnectScope(request),
      userId: user.id,
      agentMessageId,
      rating: payload.rating,
      content: payload.content,
    })

    return { data: { success: true } }
  }

  @Get(AgentMessageFeedbackRoutes.getAll.path)
  @CheckPermission(PROJECT_AGENT_MESSAGE_FEEDBACK_READ_PERMISSION, "project")
  @AddContext("agent")
  async getAll(
    @Req() request: EndpointRequestWithAgent,
  ): Promise<typeof AgentMessageFeedbackRoutes.getAll.response> {
    if (request.agent.type !== "conversation") {
      throw new Error("Unsupported agent type")
    }
    const data = await this.feedbackService.listFeedbacksForAgent({
      connectScope: getRequiredConnectScope(request),
      agentId: request.agent.id,
    })

    return {
      data: {
        feedbacks: toDto(this.configService, {
          agentMessageEntities: data.agentMessages,
          agentMessageFeedbackEntities: data.agentMessageFeedbacks,
          agentId: request.agent.id,
          agentType: request.agent.type,
        }),
      },
    }
  }
}

function toDto(
  configService: ConfigService,
  {
    agentMessageEntities,
    agentMessageFeedbackEntities,
    agentId,
    agentType,
  }: {
    agentMessageEntities: AgentMessage[]
    agentMessageFeedbackEntities: AgentMessageFeedback[]
    agentId: string
    agentType: Agent["type"]
  },
): AgentMessageFeedbackDto[] {
  return agentMessageFeedbackEntities
    .map((f) => {
      const agentMessage = agentMessageEntities.find((m) => m.id === f.agentMessageId)
      const traceUrl = agentMessage?.session(agentType)?.traceId
        ? telemetryTraceUrl(configService, agentMessage.session(agentType)!.traceId)
        : undefined
      if (!agentMessage) return null
      return {
        id: f.id,
        organizationId: f.organizationId,
        projectId: f.projectId,
        agentId,
        agentSessionId: agentMessage.sessionId,
        agentMessageId: f.agentMessageId,
        agentMessageContent: agentMessage.content,
        userId: f.userId,
        rating: f.rating,
        content: f.content,
        createdAt: f.createdAt.getTime(),
        traceUrl,
      } satisfies AgentMessageFeedbackDto
    })
    .filter((f) => f !== null)
}
