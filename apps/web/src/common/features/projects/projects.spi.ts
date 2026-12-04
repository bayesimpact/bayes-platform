import type {
  MyProject,
  Project,
  ProjectAgentSessionCategory,
  ProjectAgentSessionCategoryRevision,
  RetentionSweepRuns,
} from "./projects.models"

export interface IProjectsSpi {
  createOne: (
    params: {
      organizationId: string
    },
    payload: Pick<Project, "name">,
  ) => Promise<Project>
  getAll: (params: { organizationId: string }) => Promise<Project[]>
  getAllMine: () => Promise<MyProject[]>
  updateOne: (
    params: {
      organizationId: string
      projectId: string
    },
    payload: Pick<Project, "name">,
  ) => Promise<void>
  deleteOne: (params: { organizationId: string; projectId: string }) => Promise<void>
  getRetentionSweepRuns: (params: {
    organizationId: string
    projectId: string
  }) => Promise<RetentionSweepRuns>
  addProjectAgentSessionCategory: (
    params: { organizationId: string; projectId: string },
    payload: {
      name: string
      description: string | null
      assignToAllConversationalAgents: boolean
    },
  ) => Promise<ProjectAgentSessionCategory>
  updateProjectAgentSessionCategory: (
    params: { organizationId: string; projectId: string; categoryId: string },
    payload: Pick<ProjectAgentSessionCategory, "name" | "description">,
  ) => Promise<ProjectAgentSessionCategory>
  /** The revisions of a category, the newest first. */
  getProjectAgentSessionCategoryRevisions: (params: {
    organizationId: string
    projectId: string
    categoryId: string
  }) => Promise<ProjectAgentSessionCategoryRevision[]>
  deleteProjectAgentSessionCategory: (params: {
    organizationId: string
    projectId: string
    categoryId: string
  }) => Promise<void>
}
