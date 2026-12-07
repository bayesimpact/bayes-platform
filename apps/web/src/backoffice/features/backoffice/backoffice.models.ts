import type {
  AgentModel,
  AgentType,
  AppGrantablePermission,
  AppManifestDto,
  BackofficeAgentDetailDto,
  BackofficeAgentListFiltersDto,
  BackofficeAgentListItemDto,
  BackofficeAgentMemberDto,
  BackofficeCustomModelDto,
  BackofficeCustomModelTypeDto,
  BackofficeMaintenanceJobDto,
  BackofficeOrganizationDetailDto,
  BackofficeOrganizationDto,
  BackofficeOrganizationMemberDto,
  BackofficeOrganizationProjectDto,
  BackofficeProjectAgentDto,
  BackofficeProjectDetailDto,
  BackofficeProjectDto,
  BackofficeProjectListItemDto,
  BackofficeProjectMemberDto,
  BackofficeProjectModelDto,
  BackofficeRbacCatalogDto,
  BackofficeRbacPermissionDto,
  BackofficeRbacRoleDto,
  BackofficeRoleScopeDto,
  BackofficeUserAgentMembershipDto,
  BackofficeUserDetailDto,
  BackofficeUserDto,
  BackofficeUserGlobalRoleDto,
  BackofficeUserOrganizationMembershipDto,
  BackofficeUserProjectMembershipDto,
  BackofficeUserReviewCampaignMembershipDto,
  CreateBackofficeCustomModelRequestDto,
  CurrentTermsDto,
  DocumentsRagMode,
  EmbedIntegrationMode,
  FeatureFlagKey,
  MembershipRoleDto,
  PaginatedBackofficeAgentsDto,
  PaginatedBackofficeOrganizationsDto,
  PaginatedBackofficeProjectsDto,
  PaginatedBackofficeUsersDto,
  ReviewCampaignMembershipRole,
  TimeType,
  UpdateBackofficeCustomModelRequestDto,
  VertexLocation,
} from "@bayes-platform/api-contracts"
import { AgentModelDisplayNames, AgentProviderVendors } from "@bayes-platform/api-contracts"
import {
  type LegacyMembershipRole,
  toLegacyRole,
} from "@/common/features/memberships/membership-roles"

export type BackofficeProject = {
  id: string
  name: string
  organizationId: string
  createdAt: TimeType
  updatedAt: TimeType
  featureFlags: FeatureFlagKey[]
}

export type BackofficeOrganization = {
  id: string
  name: string
  createdAt: TimeType
}

export type BackofficeOrganizationMember = {
  userId: string
  userEmail: string
  userName: string | null
  role: LegacyMembershipRole
}

export type BackofficeOrganizationProject = {
  id: string
  name: string
  featureFlags: FeatureFlagKey[]
}

export type BackofficeOrganizationDetail = {
  id: string
  name: string
  createdAt: TimeType
  members: BackofficeOrganizationMember[]
  projects: BackofficeOrganizationProject[]
}

/** The model an agent runs: a model of the platform, or one its workspace added. */
export type BackofficeAgentModel = {
  /** The model, or the type of the workspace's model when `customModelId` is set. */
  model: AgentModel
  customModelId: string | null
  customModelName: string | null
}

export type BackofficeAgentListItem = {
  id: string
  name: string
  type: AgentType
  projectId: string
  projectName: string
  createdAt: TimeType
  /** Whether a revision is in production, so that the live channels can run the agent. */
  isPublished: boolean
  /** Of the revision in production, else of the latest revision. Null without any revision. */
  settings: (BackofficeAgentModel & { hasDocumentSearch: boolean }) | null
  /** Whether an MCP server is enabled on the agent. The built-in ones do not count. */
  hasMcpServers: boolean
  /** Whether the widget, the API integration or the public page is on. */
  hasIntegration: boolean
}

/** A model at least one listed agent runs, with how many of them do. */
export type BackofficeAgentModelOption = BackofficeAgentModel & { agentCount: number }

/** The filters of the agents list. A key left out does not filter. */
export type BackofficeAgentListFilters = BackofficeAgentListFiltersDto

export type BackofficeAgentMember = {
  userId: string
  userEmail: string
  userName: string | null
  role: LegacyMembershipRole
}

/** How an agent is set up: what its page shows. */
export type BackofficeAgentConfiguration = {
  type: AgentType
  isPublished: boolean
  /** Of the revision in production, else of the latest revision. Null without any revision. */
  settings:
    | (BackofficeAgentModel & {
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

export type BackofficeAgentDetail = {
  id: string
  name: string
  projectId: string
  projectName: string
  organizationId: string
  organizationName: string
  createdAt: TimeType
  configuration: BackofficeAgentConfiguration
  members: BackofficeAgentMember[]
  /** The people granted to read any conversation of this agent for safety review. */
  conversationReviewers: BackofficeAgentConversationReviewer[]
}

export type BackofficeAgentConversationReviewer = {
  userId: string
  email: string
  name: string | null
  grantedAt: TimeType
}

export type PaginatedBackofficeAgents = {
  agents: BackofficeAgentListItem[]
  total: number
  page: number
  limit: number
  /** The models the agents the caller may read run, whatever the filters. */
  modelOptions: BackofficeAgentModelOption[]
}

export const toBackofficeAgentListItem = (
  dto: BackofficeAgentListItemDto,
): BackofficeAgentListItem => ({
  id: dto.id,
  name: dto.name,
  type: dto.type,
  projectId: dto.projectId,
  projectName: dto.projectName,
  createdAt: dto.createdAt,
  isPublished: dto.isPublished,
  settings: dto.settings,
  hasMcpServers: dto.hasMcpServers,
  hasIntegration: dto.hasIntegration,
})

export const toPaginatedBackofficeAgents = (
  dto: PaginatedBackofficeAgentsDto,
): PaginatedBackofficeAgents => ({
  agents: dto.agents.map(toBackofficeAgentListItem),
  total: dto.total,
  page: dto.page,
  limit: dto.limit,
  modelOptions: dto.modelOptions,
})

const toBackofficeAgentMember = (dto: BackofficeAgentMemberDto): BackofficeAgentMember => ({
  userId: dto.userId,
  userEmail: dto.userEmail,
  userName: dto.userName,
  role: toLegacyRole(dto.roles) ?? "member",
})

export const toBackofficeAgentDetail = (dto: BackofficeAgentDetailDto): BackofficeAgentDetail => ({
  id: dto.id,
  name: dto.name,
  projectId: dto.projectId,
  projectName: dto.projectName,
  organizationId: dto.organizationId,
  organizationName: dto.organizationName,
  createdAt: dto.createdAt,
  configuration: dto.configuration,
  members: dto.members.map(toBackofficeAgentMember),
  conversationReviewers: dto.conversationReviewers.map((reviewer) => ({
    userId: reviewer.userId,
    email: reviewer.email,
    name: reviewer.name,
    grantedAt: reviewer.grantedAt,
  })),
})

export type BackofficeProjectListItem = {
  id: string
  name: string
  organizationId: string
  organizationName: string
  createdAt: TimeType
  featureFlags: FeatureFlagKey[]
  permissions: string[]
}

export type BackofficeProjectMember = {
  userId: string
  userEmail: string
  userName: string | null
  role: LegacyMembershipRole
}

export type BackofficeProjectAgent = {
  id: string
  name: string
  permissions: string[]
}

export type BackofficeProjectOrganization = {
  id: string
  name: string
  permissions: string[]
}

export type BackofficeProjectDetail = {
  id: string
  name: string
  organization: BackofficeProjectOrganization
  createdAt: TimeType
  featureFlags: FeatureFlagKey[]
  permissions: string[]
  members: BackofficeProjectMember[]
  hiddenMemberCount: number
  agents: BackofficeProjectAgent[]
}

export type PaginatedBackofficeProjects = {
  projects: BackofficeProjectListItem[]
  total: number
  page: number
  limit: number
}

export const toBackofficeProjectListItem = (
  dto: BackofficeProjectListItemDto,
): BackofficeProjectListItem => ({
  id: dto.id,
  name: dto.name,
  organizationId: dto.organizationId,
  organizationName: dto.organizationName,
  createdAt: dto.createdAt,
  featureFlags: dto.featureFlags,
  permissions: dto.permissions,
})

export const toPaginatedBackofficeProjects = (
  dto: PaginatedBackofficeProjectsDto,
): PaginatedBackofficeProjects => ({
  projects: dto.projects.map(toBackofficeProjectListItem),
  total: dto.total,
  page: dto.page,
  limit: dto.limit,
})

const toBackofficeProjectMember = (dto: BackofficeProjectMemberDto): BackofficeProjectMember => ({
  userId: dto.userId,
  userEmail: dto.userEmail,
  userName: dto.userName,
  role: toLegacyRole(dto.roles) ?? "member",
})

const toBackofficeProjectAgent = (dto: BackofficeProjectAgentDto): BackofficeProjectAgent => ({
  id: dto.id,
  name: dto.name,
  permissions: dto.permissions,
})

export const toBackofficeProjectDetail = (
  dto: BackofficeProjectDetailDto,
): BackofficeProjectDetail => ({
  id: dto.id,
  name: dto.name,
  organization: {
    id: dto.organization.id,
    name: dto.organization.name,
    permissions: dto.organization.permissions,
  },
  createdAt: dto.createdAt,
  featureFlags: dto.featureFlags,
  permissions: dto.permissions,
  members: dto.members.map(toBackofficeProjectMember),
  hiddenMemberCount: dto.hiddenMemberCount,
  agents: dto.agents.map(toBackofficeProjectAgent),
})

export type BackofficeUser = {
  id: string
  email: string
  name: string | null
  createdAt: TimeType
  globalRoles: { key: string; name: string }[]
}

export type BackofficeUserGlobalRole = {
  key: string
  name: string
  permissions: string[]
}

export type BackofficeUserOrganizationMembership = {
  organizationId: string
  organizationName: string
  role: LegacyMembershipRole
  roleKey: string | null
  permissions: string[]
}

export type BackofficeUserProjectMembership = {
  projectId: string
  projectName: string
  role: LegacyMembershipRole
  roleKey: string | null
  permissions: string[]
}

export type BackofficeUserAgentMembership = {
  agentId: string
  agentName: string
  role: LegacyMembershipRole
  roleKey: string | null
  permissions: string[]
}

export type BackofficeUserReviewCampaignMembership = {
  campaignId: string
  campaignName: string
  projectId: string
  role: ReviewCampaignMembershipRole
  /** The `review_campaign_*` RBAC roles, comma-separated. */
  roleKey: string | null
  permissions: string[]
}

export type BackofficeUserDetail = {
  id: string
  email: string
  name: string | null
  createdAt: TimeType
  globalRoles: BackofficeUserGlobalRole[]
  organizationMemberships: BackofficeUserOrganizationMembership[]
  projectMemberships: BackofficeUserProjectMembership[]
  agentMemberships: BackofficeUserAgentMembership[]
  reviewCampaignMemberships: BackofficeUserReviewCampaignMembership[]
}

export type BackofficeRbacPermission = {
  key: string
  description: string
}

export type BackofficeRbacRole = {
  key: string
  name: string
  scopeType: BackofficeRoleScopeDto
  permissions: string[]
}

export type BackofficeRbacCatalog = {
  roles: BackofficeRbacRole[]
  permissions: BackofficeRbacPermission[]
}

export const toBackofficeProject = (dto: BackofficeProjectDto): BackofficeProject => ({
  id: dto.id,
  name: dto.name,
  organizationId: dto.organizationId,
  createdAt: dto.createdAt,
  updatedAt: dto.updatedAt,
  featureFlags: dto.featureFlags,
})

export const toBackofficeOrganization = (
  dto: BackofficeOrganizationDto,
): BackofficeOrganization => ({
  id: dto.id,
  name: dto.name,
  createdAt: dto.createdAt,
})

const toBackofficeOrganizationMember = (
  dto: BackofficeOrganizationMemberDto,
): BackofficeOrganizationMember => ({
  userId: dto.userId,
  userEmail: dto.userEmail,
  userName: dto.userName,
  role: toLegacyRole(dto.roles) ?? "member",
})

const toBackofficeOrganizationProject = (
  dto: BackofficeOrganizationProjectDto,
): BackofficeOrganizationProject => ({
  id: dto.id,
  name: dto.name,
  featureFlags: dto.featureFlags,
})

export const toBackofficeOrganizationDetail = (
  dto: BackofficeOrganizationDetailDto,
): BackofficeOrganizationDetail => ({
  id: dto.id,
  name: dto.name,
  createdAt: dto.createdAt,
  members: dto.members.map(toBackofficeOrganizationMember),
  projects: dto.projects.map(toBackofficeOrganizationProject),
})

export type PaginatedBackofficeOrganizations = {
  organizations: BackofficeOrganization[]
  total: number
  page: number
  limit: number
}

export const toPaginatedBackofficeOrganizations = (
  dto: PaginatedBackofficeOrganizationsDto,
): PaginatedBackofficeOrganizations => ({
  organizations: dto.organizations.map(toBackofficeOrganization),
  total: dto.total,
  page: dto.page,
  limit: dto.limit,
})

export const toBackofficeUser = (dto: BackofficeUserDto): BackofficeUser => ({
  id: dto.id,
  email: dto.email,
  name: dto.name,
  createdAt: dto.createdAt,
  globalRoles: dto.globalRoles.map((globalRole) => ({
    key: globalRole.key,
    name: globalRole.name,
  })),
})

export type PaginatedBackofficeUsers = {
  users: BackofficeUser[]
  total: number
  page: number
  limit: number
}

export const toPaginatedBackofficeUsers = (
  dto: PaginatedBackofficeUsersDto,
): PaginatedBackofficeUsers => ({
  users: dto.users.map(toBackofficeUser),
  total: dto.total,
  page: dto.page,
  limit: dto.limit,
})

/** The catalog keys of the roles, comma-separated, or null without one. */
const toRoleKeys = (roles: MembershipRoleDto[]): string | null =>
  roles.length > 0 ? roles.map((role) => role.key).join(", ") : null

const toBackofficeUserOrganizationMembership = (
  dto: BackofficeUserOrganizationMembershipDto,
): BackofficeUserOrganizationMembership => ({
  organizationId: dto.organizationId,
  organizationName: dto.organizationName,
  role: toLegacyRole(dto.roles) ?? "member",
  roleKey: toRoleKeys(dto.roles),
  permissions: dto.permissions,
})

const toBackofficeUserProjectMembership = (
  dto: BackofficeUserProjectMembershipDto,
): BackofficeUserProjectMembership => ({
  projectId: dto.projectId,
  projectName: dto.projectName,
  role: toLegacyRole(dto.roles) ?? "member",
  roleKey: toRoleKeys(dto.roles),
  permissions: dto.permissions,
})

const toBackofficeUserAgentMembership = (
  dto: BackofficeUserAgentMembershipDto,
): BackofficeUserAgentMembership => ({
  agentId: dto.agentId,
  agentName: dto.agentName,
  role: toLegacyRole(dto.roles) ?? "member",
  roleKey: toRoleKeys(dto.roles),
  permissions: dto.permissions,
})

const toBackofficeUserReviewCampaignMembership = (
  dto: BackofficeUserReviewCampaignMembershipDto,
): BackofficeUserReviewCampaignMembership => ({
  campaignId: dto.campaignId,
  campaignName: dto.campaignName,
  projectId: dto.projectId,
  role: dto.roles.some((role) => role.key === "review_campaign_tester") ? "tester" : "reviewer",
  roleKey: toRoleKeys(dto.roles),
  permissions: dto.permissions,
})

const toBackofficeUserGlobalRole = (
  dto: BackofficeUserGlobalRoleDto,
): BackofficeUserGlobalRole => ({
  key: dto.key,
  name: dto.name,
  permissions: dto.permissions,
})

export const toBackofficeUserDetail = (dto: BackofficeUserDetailDto): BackofficeUserDetail => ({
  id: dto.id,
  email: dto.email,
  name: dto.name,
  createdAt: dto.createdAt,
  globalRoles: dto.globalRoles.map(toBackofficeUserGlobalRole),
  organizationMemberships: dto.organizationMemberships.map(toBackofficeUserOrganizationMembership),
  projectMemberships: dto.projectMemberships.map(toBackofficeUserProjectMembership),
  agentMemberships: dto.agentMemberships.map(toBackofficeUserAgentMembership),
  reviewCampaignMemberships: dto.reviewCampaignMemberships.map(
    toBackofficeUserReviewCampaignMembership,
  ),
})

const toBackofficeRbacPermission = (
  dto: BackofficeRbacPermissionDto,
): BackofficeRbacPermission => ({
  key: dto.key,
  description: dto.description,
})

const toBackofficeRbacRole = (dto: BackofficeRbacRoleDto): BackofficeRbacRole => ({
  key: dto.key,
  name: dto.name,
  scopeType: dto.scopeType,
  permissions: dto.permissions,
})

export const toBackofficeRbacCatalog = (dto: BackofficeRbacCatalogDto): BackofficeRbacCatalog => ({
  roles: dto.roles.map(toBackofficeRbacRole),
  permissions: dto.permissions.map(toBackofficeRbacPermission),
})

export type TermsDocuments = CurrentTermsDto

export type UpdateTermsDocumentsInput = {
  generalConditions: { url: string; version: number }
  privacyPolicy: { url: string; version: number }
  aiUsagePolicy: { url: string; version: number }
}

export type AppManifest = {
  id: string
  name: string
  slug: string
  description: string | null
  logoUrl: string | null
  grantablePermissions: AppGrantablePermission[]
  allowedRedirectUris: string[]
  appUrl: string | null
  listedInCatalog: boolean
  installInstructions: string | null
  createdAt: TimeType
}

export type CreateAppManifestInput = {
  name: string
  slug: string
  description: string | null
  logoUrl: string | null
  grantablePermissions: AppGrantablePermission[]
  allowedRedirectUris?: string[]
  appUrl?: string | null
  listedInCatalog?: boolean
  installInstructions?: string | null
}

export type UpdateAppManifestInput = Partial<CreateAppManifestInput>

/** The OAuth client an app signs in with (ADR 0029). Null until its first secret. */
export type AppOAuthClient = {
  clientId: string | null
  issuer: string
  authorizationEndpoint: string
  resource: string
}

/** A new secret, shown once: only its hash is kept. */
export type AppOAuthClientSecret = {
  clientId: string
  clientSecret: string
}

export const toAppManifest = (dto: AppManifestDto): AppManifest => ({
  id: dto.id,
  name: dto.name,
  slug: dto.slug,
  description: dto.description,
  logoUrl: dto.logoUrl,
  grantablePermissions: dto.grantablePermissions,
  allowedRedirectUris: dto.allowedRedirectUris,
  appUrl: dto.appUrl,
  listedInCatalog: dto.listedInCatalog,
  installInstructions: dto.installInstructions,
  createdAt: dto.createdAt,
})

export type MaintenanceJobRunState = "waiting" | "active" | "completed" | "failed"

export type MaintenanceJobRun = {
  state: MaintenanceJobRunState
  requestedAt: TimeType
  finishedAt: TimeType | null
  progress: { done: number; total: number } | null
  summary: string | null
  error: string | null
}

/** A one-off data migration the workers run across every organization. */
export type MaintenanceJob = {
  key: string
  title: string
  description: string
  remainingCount: number
  remainingSummary: string
  lastRun: MaintenanceJobRun | null
}

export const toMaintenanceJob = (dto: BackofficeMaintenanceJobDto): MaintenanceJob => ({
  key: dto.key,
  title: dto.title,
  description: dto.description,
  remainingCount: dto.remainingCount,
  remainingSummary: dto.remainingSummary,
  lastRun: dto.lastRun,
})

/**
 * A platform model, as one workspace offers it. `customized` says the workspace has its own
 * choice; otherwise it follows the default of the code.
 */
export type ProjectModel = {
  model: string
  /** The readable name, e.g. "Gemini 3.5 Flash". */
  name: string
  /** The vendor it is grouped under, e.g. "Google". */
  vendor: string
  provider: string
  selfHosted: boolean
  enabled: boolean
  customized: boolean
  /** Set when the provider retires the model: the ISO date and the readable name of its successor. */
  retirement: { date: string; replacement: string } | null
  /** The provider serves the model outside the European Union. */
  servedOutsideEu: boolean
  /** The zones the workspace allows for a Gemini model, in protection order. Null: no zone. */
  locations: VertexLocation[] | null
}

/** A version of an agent that a change of zones would leave with no zone to run in. */
export type AgentRevisionLosingZone = {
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
 * The API refused a change of zones: these versions would lose their zone. Sent again with
 * `confirm`, the change is saved.
 */
export class ZoneConflictError extends Error {
  constructor(readonly revisions: AgentRevisionLosingZone[]) {
    super("Agent versions would lose their zone")
  }
}

/** A model a workspace added next to the platform models: a self-hosted type on its server. */
export type CustomModel = {
  id: string
  name: string
  /** The self-hosted platform model it runs. */
  baseModel: string
  provider: string
  baseUrl: string
  hasApiKey: boolean
  servedModelName: string | null
  /** The agents whose draft or a version uses it. It cannot be deleted while they do. */
  agentCount: number
  createdAt: TimeType
}

/** A self-hosted platform model a custom model can run. */
export type CustomModelType = {
  model: string
  provider: string
}

export const toProjectModel = (dto: BackofficeProjectModelDto): ProjectModel => ({
  model: dto.model,
  name: AgentModelDisplayNames[dto.model] ?? dto.model,
  vendor: AgentProviderVendors[dto.provider] ?? dto.provider,
  provider: dto.provider,
  selfHosted: dto.selfHosted,
  enabled: dto.enabled,
  customized: dto.customized,
  retirement: dto.deprecation
    ? {
        date: dto.deprecation.deprecatedOn,
        replacement:
          AgentModelDisplayNames[dto.deprecation.recommendedReplacement] ??
          dto.deprecation.recommendedReplacement,
      }
    : null,
  servedOutsideEu: dto.servedOutsideEu,
  locations: dto.locations,
})

export const toCustomModel = (dto: BackofficeCustomModelDto): CustomModel => ({
  id: dto.id,
  name: dto.name,
  baseModel: dto.baseModel,
  provider: dto.provider,
  baseUrl: dto.baseUrl,
  hasApiKey: dto.hasApiKey,
  servedModelName: dto.servedModelName,
  agentCount: dto.agentCount,
  createdAt: dto.createdAt,
})

export const toCustomModelType = (dto: BackofficeCustomModelTypeDto): CustomModelType => ({
  model: dto.model,
  provider: dto.provider,
})

/** The models a workspace added, and the types it can add. */
export type CustomModels = {
  customModels: CustomModel[]
  types: CustomModelType[]
}

export type CreateCustomModelInput = CreateBackofficeCustomModelRequestDto
export type UpdateCustomModelInput = UpdateBackofficeCustomModelRequestDto
