import type {
  BackofficeGlobalRoleKey,
  FeatureFlagKey,
  VertexLocation,
} from "@bayes-platform/api-contracts"
import type {
  AppManifest,
  AppOAuthClient,
  AppOAuthClientSecret,
  BackofficeAgentDetail,
  BackofficeAgentListFilters,
  BackofficeOrganization,
  BackofficeOrganizationDetail,
  BackofficeProjectDetail,
  BackofficeRbacCatalog,
  BackofficeUserDetail,
  CreateAppManifestInput,
  CreateCustomModelInput,
  CustomModels,
  MaintenanceJob,
  PaginatedBackofficeAgents,
  PaginatedBackofficeOrganizations,
  PaginatedBackofficeProjects,
  PaginatedBackofficeUsers,
  ProjectModel,
  TermsDocuments,
  UpdateAppManifestInput,
  UpdateCustomModelInput,
  UpdateTermsDocumentsInput,
} from "./backoffice.models"

export interface IBackofficeSpi {
  listOrganizations: (params: {
    page?: number
    limit?: number
    search?: string
  }) => Promise<PaginatedBackofficeOrganizations>
  getOrganization: (organizationId: string) => Promise<BackofficeOrganizationDetail>
  createOrganization: (params: { name: string }) => Promise<BackofficeOrganization>
  listAgents: (params: {
    page?: number
    limit?: number
    search?: string
    filters?: BackofficeAgentListFilters
  }) => Promise<PaginatedBackofficeAgents>
  getAgent: (agentId: string) => Promise<BackofficeAgentDetail>
  grantAgentConversationReviewer: (params: { agentId: string; email: string }) => Promise<void>
  revokeAgentConversationReviewer: (params: { agentId: string; userId: string }) => Promise<void>
  listProjects: (params: {
    page?: number
    limit?: number
    search?: string
  }) => Promise<PaginatedBackofficeProjects>
  getProject: (projectId: string) => Promise<BackofficeProjectDetail>
  listUsers: (params: {
    page?: number
    limit?: number
    search?: string
  }) => Promise<PaginatedBackofficeUsers>
  getUser: (userId: string) => Promise<BackofficeUserDetail>
  grantUserGlobalRole: (params: {
    userId: string
    roleKey: BackofficeGlobalRoleKey
  }) => Promise<void>
  revokeUserGlobalRole: (params: {
    userId: string
    roleKey: BackofficeGlobalRoleKey
  }) => Promise<void>
  getRbacCatalog: () => Promise<BackofficeRbacCatalog>
  addFeatureFlag: (params: { projectId: string; featureFlagKey: FeatureFlagKey }) => Promise<void>
  removeFeatureFlag: (params: {
    projectId: string
    featureFlagKey: FeatureFlagKey
  }) => Promise<void>

  listTermsDocuments: () => Promise<TermsDocuments>
  updateTermsDocuments: (input: UpdateTermsDocumentsInput) => Promise<TermsDocuments>
  listAppManifests: () => Promise<AppManifest[]>
  createAppManifest: (input: CreateAppManifestInput) => Promise<AppManifest>
  updateAppManifest: (params: {
    appManifestId: string
    input: UpdateAppManifestInput
  }) => Promise<AppManifest>
  deleteAppManifest: (appManifestId: string) => Promise<void>
  listMaintenanceJobs: () => Promise<MaintenanceJob[]>
  runMaintenanceJob: (jobKey: string) => Promise<MaintenanceJob>
  listProjectModels: (projectId: string) => Promise<ProjectModel[]>
  setProjectModel: (params: {
    projectId: string
    model: string
    enabled: boolean
    /** Left out keeps the zones the workspace allows. */
    locations?: VertexLocation[]
    /** Saves even when agent versions lose their zone. Without it, that throws a `ZoneConflictError`. */
    confirm?: boolean
  }) => Promise<ProjectModel[]>
  /** Throws a `ZoneConflictError` when the default zones leave agent versions with none, unless `confirm`. */
  resetProjectModel: (params: {
    projectId: string
    model: string
    confirm?: boolean
  }) => Promise<ProjectModel[]>
  listCustomModels: (projectId: string) => Promise<CustomModels>
  createCustomModel: (params: {
    projectId: string
    input: CreateCustomModelInput
  }) => Promise<CustomModels>
  updateCustomModel: (params: {
    projectId: string
    customModelId: string
    input: UpdateCustomModelInput
  }) => Promise<CustomModels>
  deleteCustomModel: (params: { projectId: string; customModelId: string }) => Promise<CustomModels>
  getAppOAuthClient: (appManifestId: string) => Promise<AppOAuthClient>
  createAppOAuthClientSecret: (appManifestId: string) => Promise<AppOAuthClientSecret>
}
