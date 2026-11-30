import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { myProjectOutputSchema } from "./projects.dto"

export const StudioProjectsRoutes = {
  getAllMine: defineSchemaRoute({
    method: "get",
    path: "projects/mine",
    response: z.array(myProjectOutputSchema),
  }),
}
