import { z } from "zod"
import type { FeatureFlagsDto } from "../feature-flags/feature-flags.dto"
import type { TimeType } from "../generic"
import type { ProjectPermission } from "../rbac/permissions"

export type ProjectDto = {
  id: string
  name: string
  organizationId: string
  createdAt: TimeType
  updatedAt: TimeType
  featureFlags: FeatureFlagsDto
  agentSessionCategories: ProjectAgentSessionCategoryDto[]
  /** GDPR retention: conversations older than this many days get their content purged. Always set. */
  conversationRetentionDays: number
  /** What is kept of the conversations of the public (embed and Apps). */
  conversationStorage: ConversationStorageDto
  /** The caller's permissions on the project, limited to `PROJECT_SCOPED_PERMISSIONS`. */
  permissions: ProjectPermission[]
}

export const CONVERSATION_RETENTION_MIN_DAYS = 1
export const CONVERSATION_RETENTION_MAX_DAYS = 3650

/**
 * What a workspace keeps of the conversations of the public (embed and Apps).
 * - `keep`: the text, for `conversationRetentionDays`.
 * - `counters_only`: no text once the conversation is over. It is erased
 *   `COUNTERS_ONLY_IDLE_MINUTES` after the last message and never reaches the traces. The number
 *   of conversations and messages, the categories, the duration and the cost stay.
 */
export const CONVERSATION_STORAGE_MODES = ["keep", "counters_only"] as const
export type ConversationStorageDto = (typeof CONVERSATION_STORAGE_MODES)[number]

/** Minutes without a message before the text of a counters-only conversation is erased. */
export const COUNTERS_ONLY_IDLE_MINUTES = 30

export const updateProjectSchema = z
  .object({
    name: z.string().min(1).max(100).trim(),
    conversationRetentionDays: z
      .number()
      .int()
      .min(CONVERSATION_RETENTION_MIN_DAYS)
      .max(CONVERSATION_RETENTION_MAX_DAYS)
      .optional(),
    conversationStorage: z.enum(CONVERSATION_STORAGE_MODES).optional(),
    /**
     * Erases the public conversations the workspace already keeps. Only with `counters_only`,
     * and never implied by it: without this field they stay until their retention ends.
     */
    eraseKeptPublicConversations: z.boolean().optional(),
  })
  .strict()

export type UpdateProjectRequestDto = z.infer<typeof updateProjectSchema>

export type RetentionSweepRunStatusDto = "OK" | "PARTIAL" | "ERROR"

/** One purge run of the retention sweep, for one project. */
export type RetentionSweepRunDto = {
  id: string
  ranAt: TimeType
  purgedCount: number
  status: RetentionSweepRunStatusDto
  /** Run report in markdown. */
  report: string
}

export type RetentionSweepRunsResponseDto = {
  /** Next scheduled sweep, from the cron pattern. */
  nextRunAt: TimeType
  runs: RetentionSweepRunDto[]
}

export type ProjectAgentSessionCategoryDto = {
  id: string
  name: string
  /** What the category covers, read by the automatic classification. */
  description: string | null
  /** 1 at creation, plus one at each change of the name or of the description. */
  revision: number
  /**
   * True when a conversation carries the category. A change then applies to the next
   * classifications only.
   */
  isUsedInConversation: boolean
}

/** Slim project row for GET projects/mine, with the user's effective permissions. */
export type MyProjectDto = {
  id: string
  name: string
  organizationId: string
  featureFlags: FeatureFlagsDto
  permissions: string[]
}
