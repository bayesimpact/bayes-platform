import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { myOrganizationOutputSchema } from "./organizations.dto"

export const StudioOrganizationsRoutes = {
  getAllMine: defineSchemaRoute({
    method: "get",
    path: "organizations/mine",
    response: z.array(myOrganizationOutputSchema),
  }),
}
