import { z } from "zod"

/** The permission to open the trace of a session, which the platform grants across projects. */
export { TRACE_READ_PERMISSION } from "@bayes-platform/permissions"

/** The signed-in person, as `GET me` returns them. The app reads only these fields. */
export const meUserOutputSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  /** The permissions the person holds on the platform itself, such as reading traces. */
  globalPermissions: z.array(z.string()),
  /** The agents whose conversations the person may read for a safety review. */
  conversationReviewAgentIds: z.array(z.string()),
})

export const meOutputSchema = z.object({
  user: meUserOutputSchema,
})

export type MeUserOutputDto = z.output<typeof meUserOutputSchema>
export type MeOutputDto = z.output<typeof meOutputSchema>
