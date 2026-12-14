import type { RequestPayload, ResponseData, SuccessResponseDTO } from "../generic"
import { defineRoute } from "../helpers"
import type { ProjectAgentSessionCategoryDto } from "../projects/projects.dto"
import type {
  CreateProjectAgentSessionCategoryDto,
  ProjectAgentSessionCategoryRevisionDto,
  UpdateProjectAgentSessionCategoryDto,
} from "./project-agent-session-categories.dto"

export const ProjectAgentSessionCategoriesRoutes = {
  createOne: defineRoute<
    ResponseData<ProjectAgentSessionCategoryDto>,
    RequestPayload<CreateProjectAgentSessionCategoryDto>
  >({
    method: "post",
    path: "organizations/:organizationId/projects/:projectId/agent-session-categories",
  }),
  /** The revisions of a category, the newest first. */
  getRevisions: defineRoute<ResponseData<ProjectAgentSessionCategoryRevisionDto[]>>({
    method: "get",
    path: "organizations/:organizationId/projects/:projectId/agent-session-categories/:categoryId/revisions",
  }),
  /** Changes the name and the description of a category. */
  updateOne: defineRoute<
    ResponseData<ProjectAgentSessionCategoryDto>,
    RequestPayload<UpdateProjectAgentSessionCategoryDto>
  >({
    method: "patch",
    path: "organizations/:organizationId/projects/:projectId/agent-session-categories/:categoryId",
  }),
  deleteOne: defineRoute<ResponseData<SuccessResponseDTO>>({
    method: "delete",
    path: "organizations/:organizationId/projects/:projectId/agent-session-categories/:categoryId",
  }),
}
