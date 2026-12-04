import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { acceptTermsInputSchema, acceptTermsOutputSchema, meOutputSchema } from "./account.dto"

export const StudioAccountRoutes = {
  getMe: defineSchemaRoute({
    method: "get",
    path: "me",
    response: meOutputSchema,
  }),
  /** Records that the person accepts the current terms, as the terms page of apps/web does. */
  acceptTerms: defineSchemaRoute({
    method: "post",
    path: "me/terms-acceptances",
    body: acceptTermsInputSchema,
    response: acceptTermsOutputSchema,
  }),
}
