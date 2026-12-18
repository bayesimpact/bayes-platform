import { z } from "zod"
import type { EmbedIntegrationMode } from "../agent-embed-configs/agent-embed-configs.dto"
import { type AgentType, agentTypeSchema } from "../agents/agents.dto"
import {
  type AgentModel,
  type AgentModelDeprecation,
  type AgentProvider,
  type DocumentsRagMode,
  VERTEX_LOCATIONS,
  type VertexLocation,
} from "../agents/settings/agent-settings.dto"
import type { SpeechModel, SpeechTask } from "../agents/settings/speech-models"
import type { FeatureFlagsDto } from "../feature-flags/feature-flags.dto"
import type { TimeType } from "../generic"
import type { MembershipRoleDto, RoleScopeTypeDto } from "../rbac/membership-role.dto"

export type BackofficeProjectDto = {
  id: string
  name: string
  organizationId: string
  createdAt: TimeType
  updatedAt: TimeType
  featureFlags: FeatureFlagsDto
}

export type BackofficeOrganizationDto = {
  id: string
  name: string
  createdAt: TimeType
}

export type PaginatedBackofficeOrganizationsDto = {
  organizations: BackofficeOrganizationDto[]
  total: number
  page: number
  limit: number
}

export const createBackofficeOrganizationSchema = z
  .object({
    name: z.string().min(3).max(100).trim(),
  })
  .strict()

export type CreateBackofficeOrganizationRequestDto = z.infer<
  typeof createBackofficeOrganizationSchema
>

export type BackofficeOrganizationMemberDto = {
  userId: string
  userEmail: string
  userName: string | null
  roles: MembershipRoleDto[]
}

export type BackofficeOrganizationProjectDto = {
  id: string
  name: string
  featureFlags: FeatureFlagsDto
}

export type BackofficeOrganizationDetailDto = {
  id: string
  name: string
  createdAt: TimeType
  members: BackofficeOrganizationMemberDto[]
  projects: BackofficeOrganizationProjectDto[]
}

export type BackofficeProjectListItemDto = {
  id: string
  name: string
  organizationId: string
  organizationName: string
  createdAt: TimeType
  featureFlags: FeatureFlagsDto
  permissions: string[]
}

export type PaginatedBackofficeProjectsDto = {
  projects: BackofficeProjectListItemDto[]
  total: number
  page: number
  limit: number
}

export type BackofficeProjectMemberDto = {
  userId: string
  userEmail: string
  userName: string | null
  roles: MembershipRoleDto[]
}

export type BackofficeProjectAgentDto = {
  id: string
  name: string
  permissions: string[]
}

export type BackofficeProjectOrganizationDto = {
  id: string
  name: string
  permissions: string[]
}

export type BackofficeProjectDetailDto = {
  id: string
  name: string
  organization: BackofficeProjectOrganizationDto
  createdAt: TimeType
  featureFlags: FeatureFlagsDto
  permissions: string[]
  /** Only the members the caller may read. */
  members: BackofficeProjectMemberDto[]
  /** How many members the caller may not read, left out of `members`. */
  hiddenMemberCount: number
  agents: BackofficeProjectAgentDto[]
}

/** The model an agent runs: a model of the platform, or one its workspace added. */
export type BackofficeAgentModelDto = {
  /** The model, or the type of the workspace's model when `customModelId` is set. */
  model: AgentModel
  customModelId: string | null
  customModelName: string | null
}

/** The settings the list shows and filters on, read on one revision of the agent. */
export type BackofficeAgentListSettingsDto = BackofficeAgentModelDto & {
  /** Whether the agent searches documents, all of them or those of its tags. */
  hasDocumentSearch: boolean
}

export type BackofficeAgentListItemDto = {
  id: string
  name: string
  type: AgentType
  projectId: string
  projectName: string
  createdAt: TimeType
  /** Whether a revision is in production, so that the live channels can run the agent. */
  isPublished: boolean
  /**
   * Read on the revision in production. An agent that is not published gives those of its
   * latest revision, and null when it has no revision at all.
   */
  settings: BackofficeAgentListSettingsDto | null
  /** Whether an MCP server is enabled on the agent. The built-in ones do not count. */
  hasMcpServers: boolean
  /** Whether the widget, the API integration or the public page is on. */
  hasIntegration: boolean
}

/** A model at least one listed agent runs, with how many of them do. */
export type BackofficeAgentModelOptionDto = BackofficeAgentModelDto & {
  agentCount: number
}

export const backofficeAgentPublicationFilterSchema = z.enum(["published", "unpublished"])
export type BackofficeAgentPublicationFilter = z.infer<
  typeof backofficeAgentPublicationFilterSchema
>

/** Keeps the agents with, or without, what the filter is about. */
export const backofficeAgentPresenceFilterSchema = z.enum(["with", "without"])
export type BackofficeAgentPresenceFilter = z.infer<typeof backofficeAgentPresenceFilterSchema>

/**
 * The filters of the agents list, as query parameters. A value the schema refuses is ignored.
 * `model` alone keeps the agents on that platform model, `customModelId` those on that
 * workspace model.
 */
export const backofficeAgentListFiltersSchema = z.object({
  type: agentTypeSchema.optional().catch(undefined),
  publication: backofficeAgentPublicationFilterSchema.optional().catch(undefined),
  model: z.string().min(1).optional().catch(undefined),
  customModelId: z.uuid().optional().catch(undefined),
  documentSearch: backofficeAgentPresenceFilterSchema.optional().catch(undefined),
  mcp: backofficeAgentPresenceFilterSchema.optional().catch(undefined),
  integration: backofficeAgentPresenceFilterSchema.optional().catch(undefined),
})
export type BackofficeAgentListFiltersDto = z.infer<typeof backofficeAgentListFiltersSchema>

export type PaginatedBackofficeAgentsDto = {
  agents: BackofficeAgentListItemDto[]
  total: number
  page: number
  limit: number
  /** The models the agents the caller may read run, whatever the filters. */
  modelOptions: BackofficeAgentModelOptionDto[]
}

export type BackofficeAgentMemberDto = {
  userId: string
  userEmail: string
  userName: string | null
  roles: MembershipRoleDto[]
}

/** How an agent is set up: what its page in the backoffice shows. */
export type BackofficeAgentConfigurationDto = {
  type: AgentType
  /** Whether a revision is in production. */
  isPublished: boolean
  /** Of the revision in production, else of the latest revision. Null without any revision. */
  settings:
    | (BackofficeAgentModelDto & {
        documentsRagMode: DocumentsRagMode
        /** The tags of the agent, which it searches when the mode is `tags`. */
        documentTagNames: string[]
      })
    | null
  /** The enabled MCP servers, built-in ones left out. */
  mcpServerNames: string[]
  /** The integration that is on, the widget or the API. Null when none is. */
  integrationMode: EmbedIntegrationMode | null
  isPublicPageEnabled: boolean
}

export type BackofficeAgentDetailDto = {
  id: string
  name: string
  projectId: string
  projectName: string
  organizationId: string
  organizationName: string
  createdAt: TimeType
  configuration: BackofficeAgentConfigurationDto
  members: BackofficeAgentMemberDto[]
  /** The people granted to read any conversation of this agent for safety review. */
  conversationReviewers: BackofficeAgentConversationReviewerDto[]
}

export type BackofficeAgentConversationReviewerDto = {
  userId: string
  email: string
  name: string | null
  grantedAt: TimeType
}

export const grantBackofficeAgentConversationReviewerSchema = z.object({
  email: z.string().trim().email(),
})

export type GrantBackofficeAgentConversationReviewerRequestDto = z.infer<
  typeof grantBackofficeAgentConversationReviewerSchema
>

export type BackofficeUserDto = {
  id: string
  email: string
  name: string | null
  createdAt: TimeType
  /** The user's global roles, by key: none for most users. */
  globalRoles: BackofficeUserGlobalRoleSummaryDto[]
}

export type BackofficeUserGlobalRoleSummaryDto = {
  key: string
  name: string
}

export type PaginatedBackofficeUsersDto = {
  users: BackofficeUserDto[]
  total: number
  page: number
  limit: number
}

export type BackofficeRoleScopeDto = RoleScopeTypeDto

export type BackofficeRbacPermissionDto = {
  key: string
  description: string
}

export type BackofficeRbacRoleDto = {
  key: string
  name: string
  scopeType: BackofficeRoleScopeDto
  permissions: string[]
}

export type BackofficeRbacCatalogDto = {
  roles: BackofficeRbacRoleDto[]
  permissions: BackofficeRbacPermissionDto[]
}

/** The global roles a superadmin grants or revokes from the backoffice user page. */
export const BACKOFFICE_GLOBAL_ROLE_KEYS = [
  "platform_superadmin",
  "platform_staff",
  "platform_org_creator",
] as const

export type BackofficeGlobalRoleKey = (typeof BACKOFFICE_GLOBAL_ROLE_KEYS)[number]

export const grantBackofficeUserGlobalRoleSchema = z.object({
  roleKey: z.enum(BACKOFFICE_GLOBAL_ROLE_KEYS),
})

export type GrantBackofficeUserGlobalRoleRequestDto = z.infer<
  typeof grantBackofficeUserGlobalRoleSchema
>

export type BackofficeUserGlobalRoleDto = {
  key: string
  name: string
  permissions: string[]
}

export type BackofficeUserOrganizationMembershipDto = {
  organizationId: string
  organizationName: string
  roles: MembershipRoleDto[]
  /** Permission keys the roles grant, together. */
  permissions: string[]
}

export type BackofficeUserProjectMembershipDto = {
  projectId: string
  projectName: string
  roles: MembershipRoleDto[]
  /** Permission keys the roles grant, together. */
  permissions: string[]
}

export type BackofficeUserAgentMembershipDto = {
  agentId: string
  agentName: string
  roles: MembershipRoleDto[]
  /** Permission keys the roles grant, together. */
  permissions: string[]
}

export type BackofficeUserReviewCampaignMembershipDto = {
  campaignId: string
  campaignName: string
  projectId: string
  roles: MembershipRoleDto[]
  /** Permission keys the roles grant, together. */
  permissions: string[]
}

export type BackofficeUserDetailDto = {
  id: string
  email: string
  name: string | null
  createdAt: TimeType
  globalRoles: BackofficeUserGlobalRoleDto[]
  organizationMemberships: BackofficeUserOrganizationMembershipDto[]
  projectMemberships: BackofficeUserProjectMembershipDto[]
  agentMemberships: BackofficeUserAgentMembershipDto[]
  reviewCampaignMemberships: BackofficeUserReviewCampaignMembershipDto[]
}

export const TERMS_DOCUMENT_TYPES = [
  "general_conditions",
  "privacy_policy",
  "ai_usage_policy",
] as const
export type TermsDocumentType = (typeof TERMS_DOCUMENT_TYPES)[number]

export type TermsDocumentDto = {
  type: TermsDocumentType
  url: string
  version: number
  updatedAt: TimeType
}

export type CurrentTermsDto = {
  generalConditions: TermsDocumentDto
  privacyPolicy: TermsDocumentDto
  aiUsagePolicy: TermsDocumentDto
}

export type ListTermsDocumentsResponseDto = {
  documents: CurrentTermsDto
}

export type UpdateTermsDocumentInputDto = {
  url: string
  version: number
}

export type UpdateTermsDocumentsRequestDto = {
  generalConditions: UpdateTermsDocumentInputDto
  privacyPolicy: UpdateTermsDocumentInputDto
  aiUsagePolicy: UpdateTermsDocumentInputDto
}

/** Where the last run of a maintenance job stands, as BullMQ reports it. */
export type BackofficeMaintenanceJobRunState = "waiting" | "active" | "completed" | "failed"

export type BackofficeMaintenanceJobRunDto = {
  state: BackofficeMaintenanceJobRunState
  requestedAt: TimeType
  finishedAt: TimeType | null
  /** Items handled so far out of the total, while the run is active or once it is done. */
  progress: { done: number; total: number } | null
  /** What the run did, written by the job when it ends. */
  summary: string | null
  error: string | null
}

/**
 * A one-off maintenance job: a data migration run in the workers across every organization.
 * It is removed from the code once it has nothing left to do on every platform.
 */
export type BackofficeMaintenanceJobDto = {
  key: string
  title: string
  description: string
  /** How many items the job still has to handle. Zero means there is nothing left to run. */
  remainingCount: number
  /** The same, in words, e.g. "3 web crawls in 2 projects". */
  remainingSummary: string
  lastRun: BackofficeMaintenanceJobRunDto | null
}

export type ListBackofficeMaintenanceJobsResponseDto = {
  jobs: BackofficeMaintenanceJobDto[]
}

/**
 * A model of the code, as one workspace offers it. `customized` says the workspace set it; otherwise
 * it follows the default of the code.
 */
export type BackofficeProjectModelDto = {
  model: AgentModel
  provider: AgentProvider
  selfHosted: boolean
  enabled: boolean
  customized: boolean
  /** Set when the provider retires the model: past that date, no agent can run on it. */
  deprecation: AgentModelDeprecation | null
  /** The provider serves the model outside the European Union. */
  servedOutsideEu: boolean
  /**
   * The zones the workspace allows for the model, in protection order. Null: the model takes no
   * zone. Follows the default of the code (EU) until the workspace sets it.
   */
  locations: VertexLocation[] | null
}

/**
 * A speech model of the code, as one workspace offers it: off until someone turns it on.
 * `hasPlatformServer` says the platform runs it; without that, only a model the workspace adds on
 * its own server can do the task.
 */
export type BackofficeProjectSpeechModelDto = {
  model: SpeechModel
  task: SpeechTask
  displayName: string
  vendor: string
  enabled: boolean
  customized: boolean
  hasPlatformServer: boolean
}

export type ListBackofficeProjectModelsResponseDto = {
  models: BackofficeProjectModelDto[]
  speechModels: BackofficeProjectSpeechModelDto[]
}

export const setBackofficeProjectModelSchema = z
  .object({
    model: z.string().min(1),
    enabled: z.boolean(),
    /** Left out keeps the zones the workspace allows. Only for a model that takes a zone. */
    locations: z.array(z.enum(VERTEX_LOCATIONS)).min(1).optional(),
    /** Saves even when agent versions lose their zone (see {@link BackofficeZoneConflictDto}). */
    confirm: z.boolean().optional(),
  })
  .strict()

export type SetBackofficeProjectModelRequestDto = z.infer<typeof setBackofficeProjectModelSchema>

export const resetBackofficeProjectModelSchema = z
  .object({
    model: z.string().min(1),
    /** Resets even when agent versions lose their zone (see {@link BackofficeZoneConflictDto}). */
    confirm: z.boolean().optional(),
  })
  .strict()

export type ResetBackofficeProjectModelRequestDto = z.infer<
  typeof resetBackofficeProjectModelSchema
>

/** A version of an agent whose zone the change of zones would leave with no zone to run in. */
export type BackofficeAgentRevisionDto = {
  agentId: string
  agentName: string
  revision: number
  revisionName: string | null
  isDraft: boolean
  isProduction: boolean
  isArchived: boolean
  location: VertexLocation
}

/**
 * The body of the 409 that a change of zones gets when agent versions use a zone it takes away,
 * with no zone at least as protective left: their calls would fail. Sent again with `confirm`, the
 * change is saved.
 */
export type BackofficeZoneConflictDto = {
  code: typeof BACKOFFICE_ZONE_CONFLICT_CODE
  message: string
  revisions: BackofficeAgentRevisionDto[]
}

export const BACKOFFICE_ZONE_CONFLICT_CODE = "zone_breaks_agent_versions"

/** A model a workspace added. The key is never sent back. Only the backoffice reads the URL. */
export type BackofficeCustomModelDto = {
  id: string
  name: string
  baseModel: AgentModel | SpeechModel
  /** The provider of a model that writes answers. Null for a speech model. */
  provider: AgentProvider | null
  /** The task of a speech model. Null for a model that writes answers. */
  task: SpeechTask | null
  baseUrl: string
  hasApiKey: boolean
  servedModelName: string | null
  /** The agents with a revision on it. It cannot be deleted while there are any. */
  agentCount: number
  createdAt: TimeType
}

/** A model of the code an added model can run: a self-hosted one, or a speech model. */
export type BackofficeCustomModelTypeDto = {
  model: AgentModel | SpeechModel
  /** The provider of a model that writes answers. Null for a speech model. */
  provider: AgentProvider | null
  /** The task of a speech model. Null for a model that writes answers. */
  task: SpeechTask | null
}

export type ListBackofficeCustomModelsResponseDto = {
  customModels: BackofficeCustomModelDto[]
  types: BackofficeCustomModelTypeDto[]
}

/** A model a workspace adds next to the models of the code: a self-hosted type on its own server. */
export const createBackofficeCustomModelSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    /** The self-hosted model of the code it runs: its options and behaviour apply. */
    baseModel: z.string().min(1),
    baseUrl: z.string().trim().min(1).max(2048),
    /** Left out keeps the stored key, null removes it, a string replaces it. */
    apiKey: z.string().max(4096).nullable().optional(),
    /** The name the server knows the model by, when it differs from the base model's. */
    servedModelName: z.string().trim().min(1).max(200).nullable(),
  })
  .strict()

export type CreateBackofficeCustomModelRequestDto = z.infer<
  typeof createBackofficeCustomModelSchema
>

/** The type cannot change: agents using the model keep the options of its type. */
export const updateBackofficeCustomModelSchema = createBackofficeCustomModelSchema
  .omit({ baseModel: true })
  .strict()

export type UpdateBackofficeCustomModelRequestDto = z.infer<
  typeof updateBackofficeCustomModelSchema
>
