import { z } from "zod"
import type { TimeType } from "../generic"

export const AGENT_SESSION_CATEGORY_NAME_MAX_LENGTH = 100
export const AGENT_SESSION_CATEGORY_DESCRIPTION_MAX_LENGTH = 500

/**
 * What the category covers, in a sentence or two. The automatic classification of a conversation
 * reads it next to the name. Blank means no description.
 */
const agentSessionCategoryDescriptionSchema = z
  .string()
  .trim()
  .max(AGENT_SESSION_CATEGORY_DESCRIPTION_MAX_LENGTH)
  .nullable()
  .transform((description) => description || null)

const agentSessionCategoryNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(AGENT_SESSION_CATEGORY_NAME_MAX_LENGTH)

export const createProjectAgentSessionCategorySchema = z.object({
  name: agentSessionCategoryNameSchema,
  description: agentSessionCategoryDescriptionSchema.optional(),
  assignToAllConversationalAgents: z.boolean(),
})

export type CreateProjectAgentSessionCategoryDto = z.input<
  typeof createProjectAgentSessionCategorySchema
>

/** A change of the name or of the description makes a new revision of the category. */
export const updateProjectAgentSessionCategorySchema = z.object({
  name: agentSessionCategoryNameSchema,
  description: agentSessionCategoryDescriptionSchema,
})

export type UpdateProjectAgentSessionCategoryDto = z.input<
  typeof updateProjectAgentSessionCategorySchema
>

/** The name and the description a category had from `createdAt` until its next revision. */
export type ProjectAgentSessionCategoryRevisionDto = {
  id: string
  revision: number
  name: string
  description: string | null
  createdAt: TimeType
  /** Who made the revision. Null when the author is unknown or has left. */
  createdByName: string | null
}
