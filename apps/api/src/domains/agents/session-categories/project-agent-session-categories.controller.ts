import {
  createProjectAgentSessionCategorySchema,
  ProjectAgentSessionCategoriesRoutes,
  updateProjectAgentSessionCategorySchema,
} from "@bayes-platform/api-contracts"
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common"
import type { EndpointRequestWithProject } from "@/common/context/request.interface"
import { AddContext, RequireContext } from "@/common/context/require-context.decorator"
import { ResourceContextGuard } from "@/common/context/resource-context.guard"
import { ZodValidationPipe } from "@/common/zod-validation-pipe"
import { TrackActivity } from "@/domains/activities/track-activity.decorator"
import { JwtAuthGuard } from "@/domains/auth/jwt-auth.guard"
import { CheckPermission } from "@/domains/rbac/check-permission.decorator"
import { CheckPermissionGuard } from "@/domains/rbac/check-permission.guard"
import {
  PROJECT_AGENT_SESSION_CATEGORY_CREATE_PERMISSION,
  PROJECT_AGENT_SESSION_CATEGORY_DELETE_PERMISSION,
  PROJECT_AGENT_SESSION_CATEGORY_REVISION_READ_PERMISSION,
  PROJECT_AGENT_SESSION_CATEGORY_UPDATE_PERMISSION,
} from "@/domains/rbac/rbac.constants"
import { UserGuard } from "@/domains/users/user.guard"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import {
  ProjectAgentSessionCategoriesService,
  type ProjectAgentSessionCategoryWithUsage,
} from "./project-agent-session-categories.service"

@UseGuards(JwtAuthGuard, UserGuard, ResourceContextGuard, CheckPermissionGuard)
@RequireContext("organization")
@Controller()
export class ProjectAgentSessionCategoriesController {
  constructor(
    private readonly projectAgentSessionCategoriesService: ProjectAgentSessionCategoriesService,
  ) {}

  @Post(ProjectAgentSessionCategoriesRoutes.createOne.path)
  @CheckPermission(PROJECT_AGENT_SESSION_CATEGORY_CREATE_PERMISSION, "project")
  @AddContext("project")
  @TrackActivity({ action: "project.add_agent_session_category", entityFrom: "project" })
  async createOne(
    @Req() request: EndpointRequestWithProject,
    @Body(new ZodValidationPipe(createProjectAgentSessionCategorySchema))
    body: typeof ProjectAgentSessionCategoriesRoutes.createOne.request,
  ): Promise<typeof ProjectAgentSessionCategoriesRoutes.createOne.response> {
    const category = await this.projectAgentSessionCategoriesService.addProjectAgentSessionCategory(
      request.project!.id,
      body.payload.name,
      body.payload.assignToAllConversationalAgents,
      body.payload.description,
      request.user.id,
    )
    return { data: toProjectAgentSessionCategoryDto(category) }
  }

  @Patch(ProjectAgentSessionCategoriesRoutes.updateOne.path)
  @CheckPermission(PROJECT_AGENT_SESSION_CATEGORY_UPDATE_PERMISSION, "project")
  @AddContext("project")
  @TrackActivity({ action: "project.update_agent_session_category", entityFrom: "project" })
  async updateOne(
    @Req() request: EndpointRequestWithProject,
    @Param("categoryId", new ParseUUIDPipe()) categoryId: string,
    @Body(new ZodValidationPipe(updateProjectAgentSessionCategorySchema))
    body: typeof ProjectAgentSessionCategoriesRoutes.updateOne.request,
  ): Promise<typeof ProjectAgentSessionCategoriesRoutes.updateOne.response> {
    const category =
      await this.projectAgentSessionCategoriesService.updateProjectAgentSessionCategory(
        request.project!.id,
        categoryId,
        {
          name: body.payload.name,
          description: body.payload.description,
          userId: request.user.id,
        },
      )
    return { data: toProjectAgentSessionCategoryDto(category) }
  }

  @Get(ProjectAgentSessionCategoriesRoutes.getRevisions.path)
  @CheckPermission(PROJECT_AGENT_SESSION_CATEGORY_REVISION_READ_PERMISSION, "project")
  @AddContext("project")
  async getRevisions(
    @Req() request: EndpointRequestWithProject,
    @Param("categoryId", new ParseUUIDPipe()) categoryId: string,
  ): Promise<typeof ProjectAgentSessionCategoriesRoutes.getRevisions.response> {
    const revisions =
      await this.projectAgentSessionCategoriesService.listProjectAgentSessionCategoryRevisions(
        request.project!.id,
        categoryId,
      )
    return {
      data: revisions.map((revision) => ({
        id: revision.id,
        revision: revision.revision,
        name: revision.name,
        description: revision.description,
        createdAt: revision.createdAt.getTime(),
        createdByName: revision.createdByName,
      })),
    }
  }

  @Delete(ProjectAgentSessionCategoriesRoutes.deleteOne.path)
  @CheckPermission(PROJECT_AGENT_SESSION_CATEGORY_DELETE_PERMISSION, "project")
  @AddContext("project")
  @TrackActivity({ action: "project.delete_agent_session_category", entityFrom: "project" })
  async deleteOne(
    @Req() request: EndpointRequestWithProject,
    @Param("categoryId") categoryId: string,
  ): Promise<typeof ProjectAgentSessionCategoriesRoutes.deleteOne.response> {
    await this.projectAgentSessionCategoriesService.deleteProjectAgentSessionCategory(
      request.project!.id,
      categoryId,
    )
    return { data: { success: true } }
  }
}

function toProjectAgentSessionCategoryDto(
  category: ProjectAgentSessionCategoryWithUsage,
): (typeof ProjectAgentSessionCategoriesRoutes.createOne.response)["data"] {
  return {
    id: category.id,
    name: category.name,
    description: category.description,
    revision: category.revision,
    isUsedInConversation: category.isUsedInConversation,
  }
}
