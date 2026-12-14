import { agentPathParams, findAgent } from "../find-agent"
import type { StudioAgent } from "../studio-agents"
import { useStudioWorkspace } from "./use-studio-workspace"

/**
 * The agent of the page as the workspace holds it now. The route finds it once, before the page
 * shows, and a new name or a new version in production changes it after: the workspace, which
 * those mutations read again, has it fresh. Until the workspace reads it again after a deletion,
 * as the page leaves, the agent the route found stands in.
 */
export function useCurrentAgent(foundAgent: StudioAgent): StudioAgent {
  const { groups } = useStudioWorkspace()
  return findAgent(groups, agentPathParams(foundAgent)) ?? foundAgent
}
