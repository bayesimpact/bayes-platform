import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { AGENT_PATH, agentParamsSchema } from "../common/params.dto"
import {
  memoryOutputSchema,
  memoryParamsSchema,
  resolveMemoryProposalsInputSchema,
} from "./memories.dto"

const memoriesPath = `${AGENT_PATH}/memories/playground`

/**
 * The facts an agent remembers about the signed-in person in its playground, which keeps a
 * memory of its own, apart from the one of the app its users see. A person who may not read
 * it gets a 403, and the Studio then shows no memory.
 */
export const StudioMemoriesRoutes = {
  getAll: defineSchemaRoute({
    method: "get",
    path: memoriesPath,
    params: agentParamsSchema,
    response: z.array(memoryOutputSchema),
  }),
  deleteOne: defineSchemaRoute({
    method: "delete",
    path: `${memoriesPath}/:memoryId`,
    params: memoryParamsSchema,
    response: z.object({ success: z.boolean() }),
  }),
  deleteAll: defineSchemaRoute({
    method: "delete",
    path: memoriesPath,
    params: agentParamsSchema,
    response: z.object({ success: z.boolean() }),
  }),
  /** Saves, rewords or rejects facts the agent proposed; answers with the facts saved. */
  resolveProposals: defineSchemaRoute({
    method: "post",
    path: `${memoriesPath}/resolve-proposals`,
    params: agentParamsSchema,
    body: resolveMemoryProposalsInputSchema,
    response: z.array(memoryOutputSchema),
  }),
}
