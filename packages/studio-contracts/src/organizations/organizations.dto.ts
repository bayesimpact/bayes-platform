import { z } from "zod"

/** The permission that creates a project in an organization (see the catalog). */
export { PROJECT_CREATE_PERMISSION } from "@bayes-platform/permissions"

/** An organization the signed-in person can read, as `GET organizations/mine` returns it. */
export const myOrganizationOutputSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** The permission keys the person holds on the organization. */
  permissions: z.array(z.string()),
})

export type MyOrganizationOutputDto = z.output<typeof myOrganizationOutputSchema>
