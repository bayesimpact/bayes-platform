import { z } from "zod"

/** The permissions that read a project and open its Studio (see the catalog). */
export {
  DOCUMENT_READ_PERMISSION,
  DOCUMENT_UPDATE_PERMISSION,
  EVALUATION_UI_READ_PERMISSION,
  PROJECT_READ_PERMISSION,
  STUDIO_UI_READ_PERMISSION,
} from "@bayes-platform/permissions"

/** The feature flag of a project that shows the sources a reply relied on. */
export const SOURCES_TOOL_FEATURE_FLAG = "sources-tool" as const

/** The feature flag of a project whose playground asks the values of an agent's `{{variables}}`. */
export const PROMPT_VARIABLES_FEATURE_FLAG = "agent-prompt-variables" as const

/** A project the signed-in person can read, as `GET projects/mine` returns it. */
export const myProjectOutputSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  organizationId: z.uuid(),
  /** The feature flags turned on for the project, such as `sources-tool`. */
  featureFlags: z.array(z.string()),
  /** The permission keys the person holds on the project. */
  permissions: z.array(z.string()),
})

export type MyProjectOutputDto = z.output<typeof myProjectOutputSchema>

/** The organization a project is created in. */
export const organizationParamsSchema = z.strictObject({ organizationId: z.uuid() })

/** A new project: its name. The API sets everything else, and its creator owns it. */
export const createProjectInputSchema = z.strictObject({
  name: z.string().trim().min(1),
})

/** The project just created, of which the app reads the id: it loads the rest again. */
export const createdProjectOutputSchema = z.object({ id: z.uuid() })
