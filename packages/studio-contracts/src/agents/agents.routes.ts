import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import {
  AGENT_PATH,
  agentParamsSchema,
  PROJECT_PATH,
  projectParamsSchema,
} from "../common/params.dto"
import {
  agentVersionOutputSchema,
  createAgentInputSchema,
  duplicateAgentInputSchema,
  projectAgentOutputSchema,
} from "./agents.dto"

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
  /** Creates an agent whose settings start as a draft: `agent.create` on the project. */
  createOne: defineSchemaRoute({
    method: "post",
    path: `${PROJECT_PATH}/agents`,
    params: projectParamsSchema,
    body: createAgentInputSchema,
    response: projectAgentOutputSchema,
  }),
  /** Copies an agent into a new agent of its project, whose settings start as a draft. */
  duplicateOne: defineSchemaRoute({
    method: "post",
    path: `${AGENT_PATH}/duplicate`,
    params: agentParamsSchema,
    body: duplicateAgentInputSchema,
    response: projectAgentOutputSchema,
  }),
  /** Deletes an agent, with its conversations: `agent.delete` on the agent. */
  deleteOne: defineSchemaRoute({
    method: "delete",
    path: AGENT_PATH,
    params: agentParamsSchema,
    response: z.object({ success: z.boolean() }),
  }),
  /** The versions of an agent's settings, the draft included: `agent.settings.read`. */
  getVersions: defineSchemaRoute({
    method: "get",
    path: `${AGENT_PATH}/settings`,
    params: agentParamsSchema,
    response: z.array(agentVersionOutputSchema),
  }),
}
