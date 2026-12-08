import { selectCurrentAgentId } from "../features/agents/agents.selectors"
import { selectCurrentOrganizationId } from "../features/organizations/organizations.selectors"
import { selectCurrentProjectId } from "../features/projects/projects.selectors"
import { useRoutesBuilder } from "../routes/build-routes/context"
import { useCurrentId } from "./use-value"

export function useGetProjectRoute() {
  const organizationId = useCurrentId(selectCurrentOrganizationId)
  const projectId = useCurrentId(selectCurrentProjectId)

  const { build } = useRoutesBuilder()

  return build.projectRoute({ organizationId, projectId })
}

export function useGetAgentRoute() {
  const organizationId = useCurrentId(selectCurrentOrganizationId)
  const projectId = useCurrentId(selectCurrentProjectId)
  const agentId = useCurrentId(selectCurrentAgentId)

  const { build } = useRoutesBuilder()

  return build.agentRoute({ organizationId, projectId, agentId })
}
