import { AgentModel, DocumentsRagMode } from "@bayes-platform/api-contracts"
import {
  appManifestFactory,
  backofficeAgentDetailFactory,
  backofficeAgentListItemFactory,
  backofficeOrganizationDetailFactory,
  backofficeOrganizationFactory,
  backofficeProjectDetailFactory,
  backofficeProjectListItemFactory,
  backofficeRbacCatalogFactory,
  backofficeUserAgentMembershipFactory,
  backofficeUserDetailFactory,
  backofficeUserFactory,
  backofficeUserGlobalRoleFactory,
  backofficeUserOrganizationMembershipFactory,
  backofficeUserProjectMembershipFactory,
  backofficeUserReviewCampaignMembershipFactory,
  maintenanceJobRunFactory,
  paginatedBackofficeAgentsFactory,
  paginatedBackofficeOrganizationsFactory,
  paginatedBackofficeProjectsFactory,
  paginatedBackofficeUsersFactory,
  termsDocumentsFactory,
} from "@/backoffice/features/backoffice/backoffice.factory"
import type {
  AppManifest,
  BackofficeAgentDetail,
  BackofficeAgentListFilters,
  BackofficeAgentListItem,
  BackofficeAgentModelOption,
  BackofficeOrganization,
  BackofficeOrganizationDetail,
  BackofficeProjectDetail,
  BackofficeProjectListItem,
  BackofficeRbacCatalog,
  BackofficeUser,
  BackofficeUserDetail,
  CustomModels,
  MaintenanceJob,
  PaginatedBackofficeAgents,
  PaginatedBackofficeOrganizations,
  PaginatedBackofficeProjects,
  PaginatedBackofficeUsers,
  ProjectModel,
  TermsDocuments,
} from "@/backoffice/features/backoffice/backoffice.models"
import type { IBackofficeSpi } from "@/backoffice/features/backoffice/backoffice.spi"
import { userFactory } from "@/common/features/me/me.factory"
import type { User } from "@/common/features/me/me.models"
import type { StoryPreloadedState } from "@/stories/decorators"
import { mergeSeeds, seed } from "@/stories/seed"

export type BackofficeStoryArgs = {
  isBackofficeAuthorized: boolean
  isTermsManagementAuthorized: boolean
  isAppManagementAuthorized: boolean
  isMaintenanceJobRunAuthorized: boolean
  isWorkspaceModelManagementAuthorized: boolean
  canCreateOrganization: boolean
  canUpdateConversationReviewers: boolean
  canUpdateGlobalRoles: boolean
  withOrganizations: boolean
  withAgents: boolean
  withProjects: boolean
  withUsers: boolean
  withTermsDocuments: boolean
  withAppManifests: boolean
}

export const backofficeStoryArgs = {
  isBackofficeAuthorized: true,
  isTermsManagementAuthorized: false,
  isAppManagementAuthorized: false,
  isMaintenanceJobRunAuthorized: false,
  isWorkspaceModelManagementAuthorized: false,
  canCreateOrganization: true,
  canUpdateConversationReviewers: true,
  canUpdateGlobalRoles: true,
  withOrganizations: true,
  withAgents: true,
  withProjects: true,
  withUsers: true,
  withTermsDocuments: false,
  withAppManifests: false,
} satisfies BackofficeStoryArgs

export const backofficeStoryArgTypes = {
  isBackofficeAuthorized: { control: "boolean" },
  isTermsManagementAuthorized: { control: "boolean" },
  isAppManagementAuthorized: { control: "boolean" },
  isMaintenanceJobRunAuthorized: { control: "boolean" },
  isWorkspaceModelManagementAuthorized: { control: "boolean" },
  canCreateOrganization: { control: "boolean" },
  canUpdateConversationReviewers: { control: "boolean" },
  canUpdateGlobalRoles: { control: "boolean" },
  withOrganizations: { control: "boolean" },
  withAgents: { control: "boolean" },
  withProjects: { control: "boolean" },
  withUsers: { control: "boolean" },
  withTermsDocuments: { control: "boolean" },
  withAppManifests: { control: "boolean" },
} as const

export function buildBackofficeData(args: BackofficeStoryArgs): {
  user: User
  organizations: PaginatedBackofficeOrganizations
  agents: PaginatedBackofficeAgents
  projects: PaginatedBackofficeProjects
  users: PaginatedBackofficeUsers
  termsDocuments: TermsDocuments | null
  appManifests: AppManifest[]
  baseSeeds: StoryPreloadedState
} {
  const user = userFactory.build({
    globalPermissions: [
      ...(args.isBackofficeAuthorized ? (["backoffice.read"] as const) : []),
      ...(args.isTermsManagementAuthorized ? (["backoffice.terms.update"] as const) : []),
      ...(args.isAppManagementAuthorized ? (["backoffice.app.manage"] as const) : []),
      ...(args.isMaintenanceJobRunAuthorized ? (["backoffice.maintenance_job.run"] as const) : []),
      ...(args.isWorkspaceModelManagementAuthorized
        ? (["backoffice.project_model.update"] as const)
        : []),
      ...(args.canCreateOrganization ? (["organization.create"] as const) : []),
      ...(args.canUpdateConversationReviewers
        ? (["backoffice.conversation_reviewer.update"] as const)
        : []),
      ...(args.canUpdateGlobalRoles ? (["backoffice.global_role.update"] as const) : []),
    ],
  })

  const organizations: PaginatedBackofficeOrganizations = args.withOrganizations
    ? buildOrganizationsPage()
    : paginatedBackofficeOrganizationsFactory.build({
        organizations: [],
        total: 0,
        page: 0,
        limit: 10,
      })
  const agents: PaginatedBackofficeAgents = args.withAgents
    ? buildAgentsPage()
    : paginatedBackofficeAgentsFactory.build({ agents: [], total: 0, page: 0, limit: 10 })
  const projects: PaginatedBackofficeProjects = args.withProjects
    ? buildProjectsPage()
    : paginatedBackofficeProjectsFactory.build({ projects: [], total: 0, page: 0, limit: 10 })
  const users: PaginatedBackofficeUsers = args.withUsers
    ? buildUsersPage()
    : paginatedBackofficeUsersFactory.build({ users: [], total: 0, page: 0, limit: 10 })
  const termsDocuments =
    args.isTermsManagementAuthorized && args.withTermsDocuments
      ? termsDocumentsFactory.build()
      : null
  const appManifests =
    args.isAppManagementAuthorized && args.withAppManifests
      ? [
          appManifestFactory.build({
            logoUrl:
              "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%232563eb'/%3E%3C/svg%3E",
            listedInCatalog: true,
            appUrl: "https://assistant.example.com",
          }),
          appManifestFactory.build({ listedInCatalog: true, appUrl: null }),
          appManifestFactory.build({ listedInCatalog: false }),
        ]
      : []

  const seeds: StoryPreloadedState[] = [seed.me(user), seed.backoffice.organizations(organizations)]
  seeds.push(seed.backoffice.agents(agents))
  seeds.push(seed.backoffice.projects(projects))
  seeds.push(seed.backoffice.users(users))
  if (termsDocuments) seeds.push(seed.backoffice.termsDocuments(termsDocuments))
  if (args.isAppManagementAuthorized) seeds.push(seed.backoffice.appManifests(appManifests))

  return {
    user,
    organizations,
    agents,
    projects,
    users,
    termsDocuments,
    appManifests,
    baseSeeds: mergeSeeds(...seeds),
  }
}

function buildOrganizationsPage(): PaginatedBackofficeOrganizations {
  const organizations: BackofficeOrganization[] = backofficeOrganizationFactory.buildList(3)
  return paginatedBackofficeOrganizationsFactory.build({
    organizations,
    total: organizations.length,
    page: 0,
    limit: 10,
  })
}

/** Agents in every state the list shows: published or not, each model, search mode and channel. */
function buildAgentsPage(): PaginatedBackofficeAgents {
  const workspaceModel = {
    model: AgentModel.Gemma4_26B,
    customModelId: "7b0f6a52-3c1d-4e8a-9f2b-5d6c7e8f9a01",
    customModelName: "Team model",
  }
  const agents: BackofficeAgentListItem[] = [
    backofficeAgentListItemFactory.build({
      name: "Helpful Assistant",
      projectName: "Support",
      mcpServerNames: ["Calendar", "Search"],
      embedMode: "widget",
    }),
    backofficeAgentListItemFactory.build({
      name: "Pricing Guide",
      projectName: "Product",
      settings: { documentsRagMode: DocumentsRagMode.Tags },
      embedMode: "api",
      isPublicPageEnabled: true,
    }),
    backofficeAgentListItemFactory.build({
      name: "Summary Writer",
      projectName: "Product",
      isPublished: false,
      settings: { model: AgentModel.Gemma4_26B, documentsRagMode: DocumentsRagMode.None },
    }),
    backofficeAgentListItemFactory.build({
      name: "Form Reader",
      projectName: "Support",
      type: "extraction",
      settings: { ...workspaceModel, documentsRagMode: DocumentsRagMode.None },
    }),
    backofficeAgentListItemFactory.build({
      name: "Onboarding Helper",
      projectName: "Support",
      settings: workspaceModel,
      mcpServerNames: ["Calendar", "Notes", "Search", "Tickets"],
      isPublicPageEnabled: true,
    }),
    backofficeAgentListItemFactory.build({
      name: "New Agent",
      projectName: "Product",
      isPublished: false,
      settings: null,
    }),
  ]
  return paginatedBackofficeAgentsFactory.build({
    agents,
    total: agents.length,
    page: 0,
    limit: 10,
    modelOptions: countAgentModels(agents),
  })
}

function countAgentModels(agents: BackofficeAgentListItem[]): BackofficeAgentModelOption[] {
  const options = new Map<string, BackofficeAgentModelOption>()
  for (const agent of agents) {
    if (!agent.settings) continue
    const { model, customModelId, customModelName } = agent.settings
    const key = customModelId ?? model
    const option = options.get(key) ?? { model, customModelId, customModelName, agentCount: 0 }
    options.set(key, { ...option, agentCount: option.agentCount + 1 })
  }
  return [...options.values()].sort((left, right) => right.agentCount - left.agentCount)
}

/** What the API does with the search and the filters, so that the stories answer to them. */
function filterAgents(
  agents: BackofficeAgentListItem[],
  search: string | undefined,
  filters: BackofficeAgentListFilters,
): BackofficeAgentListItem[] {
  const pattern = search?.trim().toLowerCase() ?? ""
  return agents.filter((agent) => {
    const hasEmbed = agent.embedMode !== null
    if (
      pattern &&
      !`${agent.name} ${agent.projectName} ${agent.id}`.toLowerCase().includes(pattern)
    )
      return false
    if (filters.type && agent.type !== filters.type) return false
    if (filters.publication && agent.isPublished !== (filters.publication === "published"))
      return false
    if (filters.customModelId && agent.settings?.customModelId !== filters.customModelId)
      return false
    if (
      filters.model &&
      !filters.customModelId &&
      (agent.settings?.model !== filters.model || agent.settings.customModelId !== null)
    )
      return false
    if (filters.ragMode && agent.settings?.documentsRagMode !== filters.ragMode) return false
    if (filters.mcp && agent.mcpServerNames.length > 0 !== (filters.mcp === "with")) return false
    if (filters.embed === "embed" && !hasEmbed) return false
    if (filters.embed === "public-page" && !agent.isPublicPageEnabled) return false
    if (filters.embed === "none" && (hasEmbed || agent.isPublicPageEnabled)) return false
    return true
  })
}

function buildProjectsPage(): PaginatedBackofficeProjects {
  const total = 18
  const pageSize = 10
  const projects: BackofficeProjectListItem[] = backofficeProjectListItemFactory.buildList(pageSize)
  return paginatedBackofficeProjectsFactory.build({ projects, total, page: 0, limit: pageSize })
}

function buildUsersPage(): PaginatedBackofficeUsers {
  const total = 24
  const pageSize = 10
  const users: BackofficeUser[] = [
    backofficeUserFactory.build({
      globalRoles: [{ key: "platform_superadmin", name: "Platform Superadmin" }],
    }),
    backofficeUserFactory.build({
      globalRoles: [{ key: "platform_org_creator", name: "Platform Organization Creator" }],
    }),
    ...backofficeUserFactory.buildList(pageSize - 2),
  ]
  return paginatedBackofficeUsersFactory.build({ users, total, page: 0, limit: pageSize })
}

export function buildMockBackofficeService(overrides: {
  organizations?: PaginatedBackofficeOrganizations
  organizationDetails?: Record<string, BackofficeOrganizationDetail>
  agents?: PaginatedBackofficeAgents
  agentDetails?: Record<string, BackofficeAgentDetail>
  projects?: PaginatedBackofficeProjects
  projectDetails?: Record<string, BackofficeProjectDetail>
  users?: PaginatedBackofficeUsers
  userDetails?: Record<string, BackofficeUserDetail>
  rbacCatalog?: BackofficeRbacCatalog | null
  termsDocuments?: TermsDocuments | null
  appManifests?: AppManifest[]
  maintenanceJobs?: MaintenanceJob[]
  projectModels?: ProjectModel[]
  customModels?: CustomModels
}): IBackofficeSpi {
  const organizations =
    overrides.organizations ??
    paginatedBackofficeOrganizationsFactory.build({
      organizations: [],
      total: 0,
      page: 0,
      limit: 10,
    })
  const organizationDetails = overrides.organizationDetails ?? {}
  const agents =
    overrides.agents ??
    paginatedBackofficeAgentsFactory.build({ agents: [], total: 0, page: 0, limit: 10 })
  const agentDetails = overrides.agentDetails ?? {}
  const projects =
    overrides.projects ??
    paginatedBackofficeProjectsFactory.build({ projects: [], total: 0, page: 0, limit: 10 })
  const projectDetails = overrides.projectDetails ?? {}
  const users =
    overrides.users ??
    paginatedBackofficeUsersFactory.build({ users: [], total: 0, page: 0, limit: 10 })
  const userDetails = overrides.userDetails ?? {}
  const rbacCatalog = overrides.rbacCatalog ?? null
  const termsDocuments = overrides.termsDocuments ?? null
  let appManifests = overrides.appManifests ?? []
  let maintenanceJobs = overrides.maintenanceJobs ?? []
  const projectModels = overrides.projectModels ?? []
  const customModels = overrides.customModels ?? { customModels: [], types: [] }
  const appClientIds = new Map<string, string>()
  return {
    async listOrganizations() {
      return organizations
    },
    async createOrganization({ name }) {
      return backofficeOrganizationFactory.build({ name })
    },
    async getOrganization(organizationId) {
      const detail = organizationDetails[organizationId]
      if (!detail) {
        return backofficeOrganizationDetailFactory.build({ id: organizationId })
      }
      return detail
    },
    async listAgents({ search, filters = {} }) {
      const matching = filterAgents(agents.agents, search, filters)
      return { ...agents, agents: matching, total: matching.length }
    },
    async getAgent(agentId) {
      const detail = agentDetails[agentId]
      if (!detail) {
        return backofficeAgentDetailFactory.build({ id: agentId })
      }
      return detail
    },
    async listProjects() {
      return projects
    },
    async getProject(projectId) {
      const detail = projectDetails[projectId]
      if (!detail) {
        return backofficeProjectDetailFactory.build({ id: projectId })
      }
      return detail
    },
    async listUsers() {
      return users
    },
    async getUser(userId) {
      const detail = userDetails[userId]
      if (!detail) {
        return backofficeUserDetailFactory.build({ id: userId })
      }
      return detail
    },
    async grantAgentConversationReviewer() {},
    async revokeAgentConversationReviewer() {},
    async grantUserGlobalRole() {},
    async revokeUserGlobalRole() {},
    async getRbacCatalog() {
      if (!rbacCatalog) return backofficeRbacCatalogFactory.build()
      return rbacCatalog
    },
    async addFeatureFlag() {},
    async removeFeatureFlag() {},
    async listTermsDocuments() {
      if (!termsDocuments) throw new Error("No terms documents seeded in mock service")
      return termsDocuments
    },
    async updateTermsDocuments() {
      if (!termsDocuments) throw new Error("No terms documents seeded in mock service")
      return termsDocuments
    },
    async listAppManifests() {
      return appManifests
    },
    async listMaintenanceJobs() {
      return maintenanceJobs
    },
    async listProjectModels() {
      return projectModels
    },
    async setProjectModel() {
      return projectModels
    },
    async resetProjectModel() {
      return projectModels
    },
    async listCustomModels() {
      return customModels
    },
    async createCustomModel() {
      return customModels
    },
    async updateCustomModel() {
      return customModels
    },
    async deleteCustomModel() {
      return customModels
    },
    async runMaintenanceJob(jobKey) {
      const current = maintenanceJobs.find((job) => job.key === jobKey)
      if (!current) throw new Error(`No maintenance job ${jobKey} seeded in mock service`)
      const started = {
        ...current,
        lastRun: maintenanceJobRunFactory.build({ state: "waiting", requestedAt: Date.now() }),
      }
      maintenanceJobs = maintenanceJobs.map((job) => (job.key === jobKey ? started : job))
      return started
    },
    async createAppManifest(input) {
      const created = appManifestFactory.build(input)
      appManifests = [...appManifests, created]
      return created
    },
    async updateAppManifest({ appManifestId, input }) {
      const current = appManifests.find((manifest) => manifest.id === appManifestId)
      const updated = appManifestFactory.build({
        ...(current ?? { id: appManifestId }),
        ...input,
      })
      appManifests = appManifests.map((manifest) =>
        manifest.id === appManifestId ? updated : manifest,
      )
      return updated
    },
    async deleteAppManifest(appManifestId) {
      appManifests = appManifests.filter((manifest) => manifest.id !== appManifestId)
    },
    async getAppOAuthClient(appManifestId) {
      return {
        clientId: appClientIds.get(appManifestId) ?? null,
        issuer: "https://app.example.com/api/oauth",
        authorizationEndpoint: "https://app.example.com/oauth/authorize",
        resource: "https://app.example.com/api/apps/v1",
      }
    },
    async createAppOAuthClientSecret(appManifestId) {
      const clientId = appClientIds.get(appManifestId) ?? `app_${appManifestId.replaceAll("-", "")}`
      appClientIds.set(appManifestId, clientId)
      return { clientId, clientSecret: "example-secret-shown-once" }
    },
  }
}

export const BACKOFFICE_STORY_USER_ID = "b8a70b5a-e63a-46f9-9699-fd51dab6f24a"

export function buildInspectorUserDetail(): BackofficeUserDetail {
  const organization = backofficeOrganizationFactory.build({ name: "Acme Corp" })
  const project = backofficeProjectListItemFactory.build({
    name: "Sample project",
    organizationId: organization.id,
    organizationName: organization.name,
  })
  return backofficeUserDetailFactory.build({
    id: BACKOFFICE_STORY_USER_ID,
    email: "didier@example.com",
    name: "Didier",
    globalRoles: [
      backofficeUserGlobalRoleFactory.build({
        key: "platform_superadmin",
        name: "Platform Superadmin",
        permissions: [
          "backoffice.app.manage",
          "backoffice.read",
          "trace.read",
          "backoffice.terms.update",
          "backoffice.organization.read",
          "backoffice.project.read",
          "backoffice.project.update",
          "backoffice.agent.read",
          "backoffice.user.read",
          "organization.create",
        ],
      }),
    ],
    organizationMemberships: [
      backofficeUserOrganizationMembershipFactory.transient({ organization }).build({
        role: "owner",
        roleKey: "org_owner",
        permissions: [
          "organization.read",
          "organization.update",
          "organization.delete",
          "project.create",
          "user.read",
          "backoffice.organization.read",
          "backoffice.project.read",
          "backoffice.agent.read",
        ],
      }),
    ],
    projectMemberships: [
      backofficeUserProjectMembershipFactory
        .transient({
          project: {
            id: project.id,
            name: project.name,
            organizationId: project.organizationId,
            createdAt: project.createdAt,
            updatedAt: project.createdAt,
            featureFlags: project.featureFlags,
          },
        })
        .build({
          role: "owner",
          roleKey: "project_owner",
          permissions: [
            "project.read",
            "project.update",
            "project.delete",
            "agent.create",
            "agent.read",
            "document.read",
            "document.create",
            "document.update",
            "document.delete",
            "user.read",
            "backoffice.project.read",
            "backoffice.project.update",
            "backoffice.agent.read",
          ],
        }),
    ],
    agentMemberships: [
      backofficeUserAgentMembershipFactory.build({
        agentName: "Helpful Assistant",
        role: "owner",
        roleKey: "agent_owner",
        permissions: [
          "agent.read",
          "agent.update",
          "agent.delete",
          "user.read",
          "backoffice.agent.read",
        ],
      }),
      backofficeUserAgentMembershipFactory.build({
        agentName: "Support Agent",
        role: "admin",
        roleKey: "agent_admin",
        permissions: [
          "agent.read",
          "agent.update",
          "agent.delete",
          "user.read",
          "backoffice.agent.read",
        ],
      }),
    ],
    reviewCampaignMemberships: [
      backofficeUserReviewCampaignMembershipFactory.build({ role: "reviewer" }),
    ],
  })
}
