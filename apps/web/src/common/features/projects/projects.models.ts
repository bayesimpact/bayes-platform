import type {
  ConversationStorageDto,
  FeatureFlagsDto,
  ProjectPermission,
  TimeType,
} from "@bayes-platform/api-contracts"

export type Project = {
  id: string
  name: string
  organizationId: string
  createdAt: TimeType
  updatedAt: TimeType
  featureFlags: FeatureFlagsDto
  agentSessionCategories: ProjectAgentSessionCategory[]
  conversationRetentionDays: number
  /** What is kept of the public conversations: their text, or counters only. */
  conversationStorage: ConversationStorageDto
  permissions: ProjectPermission[]
}

export type RetentionSweepRunStatus = "OK" | "PARTIAL" | "ERROR"

/** One purge run of the retention sweep, for the current project. */
export type RetentionSweepRun = {
  id: string
  ranAt: TimeType
  purgedCount: number
  status: RetentionSweepRunStatus
  /** Run report in markdown. */
  report: string
}

export type RetentionSweepRuns = {
  nextRunAt: TimeType
  runs: RetentionSweepRun[]
}

export type ProjectAgentSessionCategory = {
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

/** The name and the description a category had from `createdAt` until its next revision. */
export type ProjectAgentSessionCategoryRevision = {
  id: string
  revision: number
  name: string
  description: string | null
  createdAt: TimeType
  /** Who made the revision. Null when the author is unknown or has left. */
  createdByName: string | null
}

/** Slim project the current user can access, with their effective permissions. */
export type MyProject = {
  id: string
  name: string
  organizationId: string
  featureFlags: FeatureFlagsDto
  permissions: string[]
}
