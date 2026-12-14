import {
  StudioAgentsRoutes,
  StudioOrganizationsRoutes,
  StudioProjectsRoutes,
} from "@bayes-platform/studio-contracts"
import { queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { groupStudioAgents, type StudioWorkspace } from "../studio-agents"
import { listStudioProjects } from "../studio-projects"
import { studioAgentKeys } from "./keys"

/**
 * What the app holds for the person: the projects (`GET projects/mine`) and the organizations
 * (`GET organizations/mine`) in parallel, then the agents of every project the app opens, the
 * ones never saved included, in parallel. One key holds them all.
 */
export const studioWorkspaceQueryOptions = () =>
  queryOptions({
    queryKey: studioAgentKeys.all,
    queryFn: async ({ signal }): Promise<StudioWorkspace> => {
      const [projects, organizations] = await Promise.all([
        apiRequest(StudioProjectsRoutes.getAllMine, { signal }),
        apiRequest(StudioOrganizationsRoutes.getAllMine, { signal }),
      ])
      const studioProjects = listStudioProjects(projects, organizations)
      const agentsOfProjects = await Promise.all(
        studioProjects.map((project) =>
          apiRequest(StudioAgentsRoutes.getAllOfProject, {
            params: { organizationId: project.organization.id, projectId: project.id },
            signal,
          }),
        ),
      )
      return {
        projects: studioProjects,
        groups: groupStudioAgents(studioProjects, agentsOfProjects),
      }
    },
  })
