import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import {
  AGENT_PATH,
  agentParamsSchema,
  PROJECT_PATH,
  projectParamsSchema,
} from "../common/params.dto"
import { agentVersionOutputSchema, projectAgentOutputSchema } from "./agents.dto"

export const StudioAgentsRoutes = {
  /**
   * The agents of a project, drafts included (`agent.draft.read` on the project): the list the
   * Studio of apps/web reads.
   */
  getAllOfProject: defineSchemaRoute({
    method: "get",
    path: `${PROJECT_PATH}/agents-with-drafts`,
    params: projectParamsSchema,
    response: z.array(projectAgentOutputSchema),
  }),
  /** The versions of an agent's settings, the draft included: `agent.settings.read`. */
  getVersions: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/settings`,
    params: agentParamsSchema,
    response: z.array(agentVersionOutputSchema),
  }),
}
