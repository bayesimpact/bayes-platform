/**
 * The path of a project, which the paths of its routes start with. It opens with a slash, as the
 * chat's routes ask of a project path (`ProjectPath`): the route helper adds none then.
 */
export const PROJECT_PATH = "/organizations/:organizationId/projects/:projectId"

/** The path of an agent, which the paths of its routes start with. */
export const AGENT_PATH = `${PROJECT_PATH}/agents/:agentId`

// The params of the routes under a project and under an agent, which the chat's contracts declare.
export {
  type AgentParamsDto,
  agentParamsSchema,
  type ProjectParamsDto,
  projectParamsSchema,
} from "@bayes-platform/chat-contracts"
