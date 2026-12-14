import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import {
  createdProjectOutputSchema,
  createProjectInputSchema,
  myProjectOutputSchema,
  organizationParamsSchema,
} from "./projects.dto"

export const StudioProjectsRoutes = {
  getAllMine: defineSchemaRoute({
    method: "get",
    path: "projects/mine",
    response: z.array(myProjectOutputSchema),
  }),
  /** Creates a project, which its creator owns: `project.create` on the organization. */
  createOne: defineSchemaRoute({
    method: "post",
    path: "organizations/:organizationId/projects",
    params: organizationParamsSchema,
    body: createProjectInputSchema,
    response: createdProjectOutputSchema,
  }),
}
