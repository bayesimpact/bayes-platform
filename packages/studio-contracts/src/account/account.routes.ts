import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { meOutputSchema } from "./account.dto"

export const StudioAccountRoutes = {
  getMe: defineSchemaRoute({
    method: "get",
    path: "me",
    response: meOutputSchema,
  }),
}
