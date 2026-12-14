import {
  AGENT_UPDATE_PERMISSION,
  type AgentEmbedConfigDto,
  AgentEmbedConfigsRoutes,
} from "@bayes-platform/api-contracts"
import { Body, Controller, Get, Patch, Req, UseGuards } from "@nestjs/common"
import type { EndpointRequestWithAgent } from "@/common/context/request.interface"
import { getRequiredConnectScope } from "@/common/context/request-context.helpers"
import { AddContext, RequireContext } from "@/common/context/require-context.decorator"
import { ResourceContextGuard } from "@/common/context/resource-context.guard"
import { JwtAuthGuard } from "@/domains/auth/jwt-auth.guard"
import { CheckPermission } from "@/domains/rbac/check-permission.decorator"
import { CheckPermissionGuard } from "@/domains/rbac/check-permission.guard"
import { UserGuard } from "@/domains/users/user.guard"
import type { AgentEmbedConfig } from "./agent-embed-config.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentEmbedConfigsService } from "./agent-embed-configs.service"

@UseGuards(JwtAuthGuard, UserGuard, ResourceContextGuard, CheckPermissionGuard)
@RequireContext("organization", "project")
@Controller()
export class AgentEmbedConfigsManagementController {
  constructor(private readonly agentEmbedConfigsService: AgentEmbedConfigsService) {}

  @Get(AgentEmbedConfigsRoutes.getOne.path)
  @CheckPermission(AGENT_UPDATE_PERMISSION, "agent")
  @AddContext("agent")
  async getOne(
    @Req() request: EndpointRequestWithAgent,
  ): Promise<typeof AgentEmbedConfigsRoutes.getOne.response> {
    const { organizationId, projectId } = getRequiredConnectScope(request)
    const config = await this.agentEmbedConfigsService.upsert({
      agentId: request.agent.id,
      organizationId,
      projectId,
    })
    return { data: toAgentEmbedConfigDto(config) }
  }

  @Patch(AgentEmbedConfigsRoutes.updateOne.path)
  @CheckPermission(AGENT_UPDATE_PERMISSION, "agent")
  @AddContext("agent")
  async updateOne(
    @Req() request: EndpointRequestWithAgent,
    @Body() { payload }: typeof AgentEmbedConfigsRoutes.updateOne.request,
  ): Promise<typeof AgentEmbedConfigsRoutes.updateOne.response> {
    const {
      isEnabled,
      integrationMode,
      allowedOrigins,
      isPublicPageEnabled,
      title,
      logoUrl,
      primaryColor,
      bannerText,
    } = payload ?? {}
    await this.agentEmbedConfigsService.update(request.agent.id, {
      isEnabled,
      integrationMode,
      allowedOrigins,
      isPublicPageEnabled,
      title,
      logoUrl,
      primaryColor,
      bannerText,
    })
    return { data: { success: true } }
  }
}

function toAgentEmbedConfigDto(entity: AgentEmbedConfig): AgentEmbedConfigDto {
  return {
    id: entity.id,
    agentId: entity.agentId,
    embedToken: entity.embedToken,
    isEnabled: entity.isEnabled,
    integrationMode: entity.integrationMode,
    allowedOrigins: entity.allowedOrigins,
    isPublicPageEnabled: entity.isPublicPageEnabled,
    title: entity.title,
    logoUrl: entity.logoUrl,
    primaryColor: entity.primaryColor,
    bannerText: entity.bannerText,
    createdAt: entity.createdAt.getTime(),
    updatedAt: entity.updatedAt.getTime(),
  }
}
