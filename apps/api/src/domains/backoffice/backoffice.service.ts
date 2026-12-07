import type {
  BackofficeAgentConfigurationDto,
  BackofficeAgentListFiltersDto,
  BackofficeGlobalRoleKey,
  FeatureFlagKey,
} from "@bayes-platform/api-contracts"
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common"
import { InjectRepository } from "@nestjs/typeorm"
import { In, type Repository } from "typeorm"
import type { AgentConversationReviewerRecord } from "@/domains/agents/conversation-reviewers/agent-conversation-reviewer.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentConversationReviewersService } from "@/domains/agents/conversation-reviewers/agent-conversation-reviewers.service"
import type { AgentMembershipModel } from "@/domains/agents/memberships/agent-membership.model"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentMembershipsService } from "@/domains/agents/memberships/agent-memberships.service"
import type { OrganizationMembershipModel } from "@/domains/organizations/memberships/organization-membership.model"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { OrganizationMembershipsService } from "@/domains/organizations/memberships/organization-memberships.service"
import type { ProjectMembershipModel } from "@/domains/projects/memberships/project-membership.model"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ProjectMembershipsService } from "@/domains/projects/memberships/project-memberships.service"
import { listRoleIds } from "@/domains/rbac/membership-roles"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { PermissionService, type ResourceIdsScope } from "@/domains/rbac/permission.service"
import type { ResolvedRole } from "@/domains/rbac/permission.types"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { PlatformRoleService } from "@/domains/rbac/platform-role.service"
import {
  BACKOFFICE_AGENT_READ_PERMISSION,
  BACKOFFICE_ORGANIZATION_READ_PERMISSION,
  BACKOFFICE_PROJECT_READ_PERMISSION,
  PLATFORM_SUPERADMIN_ROLE,
  READ_PERMISSION_RESOURCE_TYPE_MAP,
  RESOURCE_TYPE_PERMISSIONS_MAP,
  type ResourceReadPermission,
} from "@/domains/rbac/rbac.constants"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { WorkspaceModelsService } from "@/external/llm/workspace-models/workspace-models.service"
import { Agent } from "../agents/agent.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentRepository } from "../agents/agent.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentSettingsRepository } from "../agents/settings/agent-settings.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { DocumentTagRepository } from "../documents/tags/document-tag.repository"
import { FeatureFlag } from "../feature-flags/feature-flag.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentMcpServerRepository } from "../mcp-servers/agent-mcp-server.repository"
import { Organization } from "../organizations/organization.entity"
import { Project } from "../projects/project.entity"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { AgentEmbedConfigsService } from "../public-chat/agent-embed-configs/agent-embed-configs.service"
import type { ReviewCampaignMembershipModel } from "../review-campaigns/memberships/review-campaign-membership.model"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { ReviewCampaignMembershipsService } from "../review-campaigns/memberships/review-campaign-memberships.service"
import { isServiceUser } from "../users/service-user.helpers"
import { User } from "../users/user.entity"
import type {
  BackofficeAgentListRecord,
  BackofficeAgentModelOptionRecord,
} from "./backoffice-agent.repository"
// biome-ignore lint/style/useImportType: Required at runtime for NestJS DI
import { BackofficeAgentRepository } from "./backoffice-agent.repository"

function sortMembershipsByUserEmail<TMembership extends { user: { email: string } }>(
  memberships: TMembership[],
): TMembership[] {
  return [...memberships].sort((left, right) =>
    left.user.email.localeCompare(right.user.email, undefined, { sensitivity: "base" }),
  )
}

function sortOrganizationMembershipsByOrganizationName(
  memberships: OrganizationMembershipModel[],
): OrganizationMembershipModel[] {
  return [...memberships].sort((left, right) =>
    left.organization.name.localeCompare(right.organization.name, undefined, {
      sensitivity: "base",
    }),
  )
}

function sortProjectMembershipsByProjectName(
  memberships: ProjectMembershipModel[],
): ProjectMembershipModel[] {
  return [...memberships].sort((left, right) =>
    left.project.name.localeCompare(right.project.name, undefined, { sensitivity: "base" }),
  )
}

function sortAgentMembershipsByAgentName(
  memberships: AgentMembershipModel[],
): AgentMembershipModel[] {
  return [...memberships].sort((left, right) =>
    left.agent.name.localeCompare(right.agent.name, undefined, { sensitivity: "base" }),
  )
}

function sortReviewCampaignMembershipsByCampaignName(
  memberships: ReviewCampaignMembershipModel[],
): ReviewCampaignMembershipModel[] {
  return [...memberships].sort((left, right) => {
    const campaignNameCompare = left.campaign.name.localeCompare(right.campaign.name, undefined, {
      sensitivity: "base",
    })
    if (campaignNameCompare !== 0) return campaignNameCompare
    return left.membershipRole.key.localeCompare(right.membershipRole.key)
  })
}

@Injectable()
export class BackofficeService {
  constructor(
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(Project) private readonly projectRepository: Repository<Project>,
    @InjectRepository(FeatureFlag)
    private readonly featureFlagRepository: Repository<FeatureFlag>,
    @InjectRepository(User) private readonly userRepository: Repository<User>,
    @InjectRepository(Agent) private readonly agentRepository: Repository<Agent>,
    private readonly organizationMembershipsService: OrganizationMembershipsService,
    private readonly projectMembershipsService: ProjectMembershipsService,
    private readonly agentMembershipsService: AgentMembershipsService,
    private readonly reviewCampaignMembershipsService: ReviewCampaignMembershipsService,
    private readonly permissionService: PermissionService,
    private readonly agentConversationReviewersService: AgentConversationReviewersService,
    private readonly platformRoleService: PlatformRoleService,
    private readonly backofficeAgentRepository: BackofficeAgentRepository,
    // Named apart from `agentRepository`, the TypeORM repository the older methods still use.
    private readonly agentDomainRepository: AgentRepository,
    private readonly agentSettingsRepository: AgentSettingsRepository,
    private readonly agentMcpServerRepository: AgentMcpServerRepository,
    private readonly agentEmbedConfigsService: AgentEmbedConfigsService,
    private readonly documentTagRepository: DocumentTagRepository,
    private readonly workspaceModelsService: WorkspaceModelsService,
  ) {}

  async createOrganization({
    actingUserId,
    name,
  }: {
    actingUserId: string
    name: string
  }): Promise<Organization> {
    const trimmedName = name?.trim() ?? ""
    if (trimmedName.length < 3) {
      throw new BadRequestException("Organization name must be at least 3 characters long")
    }

    const organization = this.organizationRepository.create({ name: trimmedName })
    const savedOrganization = await this.organizationRepository.save(organization)

    await this.organizationMembershipsService.createOrganizationOwnerMembership({
      userId: actingUserId,
      organizationId: savedOrganization.id,
    })

    return savedOrganization
  }

  async listOrganizations({
    userId,
    page,
    limit,
    search,
  }: {
    userId: string
    page: number
    limit: number
    search?: string
  }): Promise<{ organizations: Organization[]; total: number }> {
    const qb = this.organizationRepository
      .createQueryBuilder("organization")
      .orderBy("LOWER(organization.name)", "ASC")

    const organizationIds = await this.permissionService.listResourceIds(
      userId,
      BACKOFFICE_ORGANIZATION_READ_PERMISSION,
    )
    if (organizationIds.length === 0) {
      return { organizations: [], total: 0 }
    }
    qb.andWhere("organization.id IN (:...organizationIds)", {
      organizationIds,
    })

    const trimmedSearch = search?.trim()
    if (trimmedSearch) {
      const searchPattern = `%${trimmedSearch.toLowerCase()}%`
      qb.andWhere(
        "(LOWER(organization.name) LIKE :searchPattern OR CAST(organization.id AS TEXT) LIKE :searchPattern)",
        { searchPattern },
      )
    }

    const [organizations, total] = await qb
      .skip(page * limit)
      .take(limit)
      .getManyAndCount()
    return { organizations, total }
  }

  async getOrganizationDetail({ targetOrganizationId }: { targetOrganizationId: string }): Promise<{
    organization: Organization
    members: OrganizationMembershipModel[]
    projects: Project[]
  } | null> {
    const organization = await this.organizationRepository.findOne({
      where: { id: targetOrganizationId },
    })
    if (!organization) return null

    const [members, rawProjects] = await Promise.all([
      this.organizationMembershipsService.listOrganizationMemberships(targetOrganizationId),
      this.projectRepository
        .createQueryBuilder("project")
        .select(["project.id", "project.name"])
        .where("project.organizationId = :organizationId", { organizationId: targetOrganizationId })
        .orderBy("project.name", "ASC")
        .getMany(),
    ])

    const projects = await this.attachFeatureFlagsToProjects(rawProjects)

    return { organization, members, projects }
  }

  async listAgents({
    userId,
    page,
    limit,
    search,
    filters,
  }: {
    userId: string
    page: number
    limit: number
    search?: string
    filters: BackofficeAgentListFiltersDto
  }): Promise<{
    agents: BackofficeAgentListRecord[]
    total: number
    modelOptions: BackofficeAgentModelOptionRecord[]
  }> {
    const agentIds = await this.permissionService.listResourceIds(
      userId,
      BACKOFFICE_AGENT_READ_PERMISSION,
    )
    const [{ agents, total }, modelOptions] = await Promise.all([
      this.backofficeAgentRepository.findPage({ agentIds, page, limit, search, filters }),
      this.backofficeAgentRepository.countModels(agentIds),
    ])
    return { agents, total, modelOptions }
  }

  async getAgentDetail({ targetAgentId }: { targetAgentId: string }): Promise<{
    agent: Agent
    configuration: BackofficeAgentConfigurationDto
    members: AgentMembershipModel[]
    conversationReviewers: AgentConversationReviewerRecord[]
  } | null> {
    const agent = await this.agentRepository
      .createQueryBuilder("agent")
      .select([
        "agent.id",
        "agent.name",
        "agent.createdAt",
        "agent.projectId",
        "agent.organizationId",
      ])
      .leftJoin("agent.project", "project")
      .addSelect(["project.id", "project.name", "project.organizationId"])
      .leftJoin("project.organization", "organization")
      .addSelect(["organization.id", "organization.name"])
      .where("agent.id = :agentId", { agentId: targetAgentId })
      .getOne()

    if (!agent) return null

    const [configuration, members, conversationReviewers] = await Promise.all([
      this.readAgentConfiguration(agent),
      this.agentMembershipsService
        .listAgentMemberships(targetAgentId)
        .then(sortMembershipsByUserEmail),
      this.agentConversationReviewersService.listReviewersOfAgent(targetAgentId),
    ])

    if (!configuration) return null

    return { agent, configuration, members, conversationReviewers }
  }

  /**
   * How the agent is set up, read through the repository of each domain. The revision is the
   * one the agents list reads: the one in production, else the newest that is not archived.
   */
  private async readAgentConfiguration(
    agent: Pick<Agent, "id" | "projectId" | "organizationId">,
  ): Promise<BackofficeAgentConfigurationDto | null> {
    const connectScope = { organizationId: agent.organizationId, projectId: agent.projectId }
    const [source, production, mcpServerNames, embedConfig] = await Promise.all([
      this.agentDomainRepository.findDuplicationSource(connectScope, agent.id),
      this.agentSettingsRepository.findProduction(connectScope, agent.id),
      this.agentMcpServerRepository.findEnabledServerNames(agent.id),
      this.agentEmbedConfigsService.findByAgentId(agent.id),
    ])
    if (!source) return null

    const revision =
      production ?? (await this.agentSettingsRepository.findLatest(connectScope, agent.id))
    const [documentTags, customModels] = await Promise.all([
      this.documentTagRepository.findByIds(connectScope, source.documentTagIds),
      revision?.customModelId
        ? this.workspaceModelsService.listCustomModels(agent.projectId)
        : Promise.resolve([]),
    ])

    return {
      type: source.type,
      isPublished: production !== null,
      settings: revision
        ? {
            model: revision.model,
            customModelId: revision.customModelId,
            customModelName:
              customModels.find((customModel) => customModel.id === revision.customModelId)?.name ??
              null,
            documentsRagMode: revision.documentsRagMode,
            documentTagNames: documentTags
              .map((documentTag) => documentTag.name)
              .sort((first, second) => first.localeCompare(second)),
          }
        : null,
      mcpServerNames,
      integrationMode: embedConfig?.isEnabled ? embedConfig.integrationMode : null,
      isPublicPageEnabled: embedConfig?.isPublicPageEnabled ?? false,
    }
  }

  /**
   * Grants the safety review of one agent to the user with this email. The account must exist:
   * a right to read conversations is never given to an address nobody has signed in with.
   */
  async grantAgentConversationReviewer({
    agentId,
    email,
  }: {
    agentId: string
    email: string
  }): Promise<void> {
    const agent = await this.agentRepository.findOne({ where: { id: agentId } })
    if (!agent) throw new NotFoundException(`Agent ${agentId} not found`)
    const user = await this.userRepository.findOne({ where: { email: email.toLowerCase() } })
    if (!user) throw new NotFoundException(`No user with email ${email}`)
    await this.agentConversationReviewersService.grant({ userId: user.id, agentId })
  }

  async revokeAgentConversationReviewer({
    agentId,
    userId,
  }: {
    agentId: string
    userId: string
  }): Promise<void> {
    await this.agentConversationReviewersService.revoke({ userId, agentId })
  }

  async grantUserGlobalRole({
    userId,
    roleKey,
  }: {
    userId: string
    roleKey: BackofficeGlobalRoleKey
  }): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id: userId } })
    if (!user) throw new NotFoundException(`User ${userId} not found`)
    if (isServiceUser(user)) throw new BadRequestException("A service user holds no global role")
    await this.platformRoleService.grantGlobalRole(userId, roleKey)
  }

  async revokeUserGlobalRole({
    userId,
    roleKey,
  }: {
    userId: string
    roleKey: BackofficeGlobalRoleKey
  }): Promise<void> {
    if (roleKey === PLATFORM_SUPERADMIN_ROLE) {
      const [heldRoleKeys, superadminCount] = await Promise.all([
        this.platformRoleService.listGlobalRoles(userId),
        this.platformRoleService.countGlobalRoleHolders(PLATFORM_SUPERADMIN_ROLE),
      ])
      // Nobody could grant a global role from the backoffice any more.
      if (heldRoleKeys.includes(PLATFORM_SUPERADMIN_ROLE) && superadminCount <= 1) {
        throw new BadRequestException("The last platform superadmin cannot lose the role")
      }
    }
    await this.platformRoleService.revokeGlobalRole(userId, roleKey)
  }

  async listUsers({
    userId,
    page,
    limit,
    search,
  }: {
    userId: string
    page: number
    limit: number
    search?: string
  }): Promise<{
    users: User[]
    total: number
    globalRolesByUserId: Map<string, { key: string; name: string }[]>
  }> {
    const qb = this.userRepository.createQueryBuilder("user").orderBy("LOWER(user.email)", "ASC")

    const visibleUsers = await this.findVisibleUserIds(userId)
    if (visibleUsers.scope === "ids") {
      if (visibleUsers.ids.length === 0) {
        return { users: [], total: 0, globalRolesByUserId: new Map() }
      }
      qb.andWhere("user.id IN (:...visibleUserIds)", {
        visibleUserIds: visibleUsers.ids,
      })
    }

    const trimmedSearch = search?.trim()
    if (trimmedSearch) {
      const searchPattern = `%${trimmedSearch.toLowerCase()}%`
      qb.andWhere(
        `(
          LOWER("user"."email") LIKE :searchPattern
          OR LOWER(COALESCE("user"."name", '')) LIKE :searchPattern
          OR CAST("user"."id" AS TEXT) LIKE :searchPattern
        )`,
        { searchPattern },
      )
    }

    const [users, total] = await qb
      .skip(page * limit)
      .take(limit)
      .getManyAndCount()

    const globalRolesByUserId = await this.platformRoleService.listGlobalRolesByUserIds(
      users.map((user) => user.id),
    )
    return { users, total, globalRolesByUserId }
  }

  async listProjects({
    userId,
    page,
    limit,
    search,
  }: {
    userId: string
    page: number
    limit: number
    search?: string
  }): Promise<{ projects: { project: Project; permissions: string[] }[]; total: number }> {
    const qb = this.projectRepository
      .createQueryBuilder("project")
      .leftJoin("project.organization", "org")
      .addSelect(["org.id", "org.name"])
      .orderBy("project.name", "ASC")

    const projectIds = await this.permissionService.listResourceIds(
      userId,
      BACKOFFICE_PROJECT_READ_PERMISSION,
    )
    if (projectIds.length === 0) {
      return { projects: [], total: 0 }
    }
    qb.andWhere("project.id IN (:...projectIds)", { projectIds })

    const trimmedSearch = search?.trim()
    if (trimmedSearch) {
      const searchPattern = `%${trimmedSearch.toLowerCase()}%`
      qb.andWhere(
        `(
          LOWER(project.name) LIKE :searchPattern
          OR LOWER(org.name) LIKE :searchPattern
          OR CAST(project.id AS TEXT) LIKE :searchPattern
        )`,
        { searchPattern },
      )
    }

    const [rawProjects, total] = await qb
      .skip(page * limit)
      .take(limit)
      .getManyAndCount()

    const projects = await this.attachFeatureFlagsToProjects(rawProjects)

    // each row edits its feature flags: the caller needs its permissions on the project to know
    // whether it may
    const permissionsByProjectId = await this.listPermissionsByResourceId({
      userId,
      readPermission: BACKOFFICE_PROJECT_READ_PERMISSION,
    })

    return {
      projects: projects.map((project) => ({
        project,
        permissions: permissionsByProjectId(project.id),
      })),
      total,
    }
  }

  private async attachFeatureFlagsToProjects(projects: Project[]): Promise<Project[]> {
    if (projects.length === 0) return projects
    const projectIds = projects.map((project) => project.id)
    const featureFlags = await this.featureFlagRepository.find({
      where: { projectId: In(projectIds) },
      select: ["projectId", "featureFlagKey", "enabled"],
    })
    const featureFlagsByProjectId = new Map<string, typeof featureFlags>()
    for (const featureFlag of featureFlags) {
      const existing = featureFlagsByProjectId.get(featureFlag.projectId) ?? []
      existing.push(featureFlag)
      featureFlagsByProjectId.set(featureFlag.projectId, existing)
    }
    return projects.map((project) => ({
      ...project,
      featureFlags: featureFlagsByProjectId.get(project.id) ?? [],
    }))
  }

  async getProjectDetail({
    requestingUserId,
    targetProjectId,
  }: {
    requestingUserId: string
    targetProjectId: string
  }): Promise<{
    project: Project
    permissions: string[]
    organizationPermissions: string[]
    members: ProjectMembershipModel[]
    visibleUsers: ResourceIdsScope
    agents: { agent: Agent; permissions: string[] }[]
  } | null> {
    const project = await this.projectRepository
      .createQueryBuilder("project")
      .leftJoin("project.organization", "org")
      .addSelect(["org.id", "org.name"])
      .leftJoinAndSelect("project.featureFlags", "featureFlag")
      .where("project.id = :id", { id: targetProjectId })
      .getOne()
    if (!project) return null

    const [members, agents] = await Promise.all([
      sortMembershipsByUserEmail(
        await this.projectMembershipsService.listProjectMemberships(targetProjectId),
      ),
      this.agentRepository
        .createQueryBuilder("agent")
        .select(["agent.id", "agent.name"])
        .where("agent.projectId = :projectId", { projectId: targetProjectId })
        .orderBy("LOWER(agent.name)", "ASC")
        .getMany(),
    ])

    // the page edits the project's feature flags and links to the organization, to each agent and
    // to each member: the caller needs their permissions to know what it may do
    const globalPermissions = await this.permissionService.listGlobalPermissions(requestingUserId)
    const [permissions, organizationPermissions, agentsPermissions, visibleUsers] =
      await Promise.all([
        this.listPermissionsOn({
          userId: requestingUserId,
          globalPermissions,
          readPermission: BACKOFFICE_PROJECT_READ_PERMISSION,
          resourceId: project.id,
        }),
        this.listPermissionsOn({
          userId: requestingUserId,
          globalPermissions,
          readPermission: BACKOFFICE_ORGANIZATION_READ_PERMISSION,
          resourceId: project.organizationId,
        }),
        Promise.all(
          agents.map((agent) =>
            this.listPermissionsOn({
              userId: requestingUserId,
              globalPermissions,
              readPermission: BACKOFFICE_AGENT_READ_PERMISSION,
              resourceId: agent.id,
            }),
          ),
        ),
        this.findVisibleUserIds(requestingUserId),
      ])

    return {
      project,
      permissions,
      organizationPermissions,
      members,
      visibleUsers,
      agents: agents.map((agent, index) => ({
        agent,
        permissions: agentsPermissions[index] ?? [],
      })),
    }
  }

  /**
   * The caller's permissions on every resource of a type, global roles included, in one pass:
   * listResourcePermissions only reads memberships, as listResourcePermissionsFor does.
   */
  private async listPermissionsByResourceId({
    userId,
    readPermission,
  }: {
    userId: string
    readPermission: ResourceReadPermission
  }): Promise<(resourceId: string) => string[]> {
    const resourceTypePermissions: readonly string[] =
      RESOURCE_TYPE_PERMISSIONS_MAP[READ_PERMISSION_RESOURCE_TYPE_MAP[readPermission]]
    const [globalPermissions, permissionsByResourceId] = await Promise.all([
      this.permissionService.listGlobalPermissions(userId),
      this.permissionService.listResourcePermissions(userId, readPermission),
    ])
    const globalResourcePermissions = globalPermissions.filter((permission) =>
      resourceTypePermissions.includes(permission),
    )
    return (resourceId) => [
      ...new Set([
        ...(permissionsByResourceId.get(resourceId) ?? []),
        ...globalResourcePermissions,
      ]),
    ]
  }

  /**
   * The caller's permissions on one resource, global roles included: listResourcePermissionsFor
   * only reads the memberships on the resource and its parents, so a platform role would
   * otherwise get none.
   */
  private async listPermissionsOn({
    userId,
    globalPermissions,
    readPermission,
    resourceId,
  }: {
    userId: string
    globalPermissions: string[]
    readPermission: ResourceReadPermission
    resourceId: string
  }): Promise<string[]> {
    const resourceTypePermissions: readonly string[] =
      RESOURCE_TYPE_PERMISSIONS_MAP[READ_PERMISSION_RESOURCE_TYPE_MAP[readPermission]]
    const resourcePermissions = await this.permissionService.listResourcePermissionsFor(
      userId,
      readPermission,
      resourceId,
    )
    return [
      ...new Set([
        ...resourcePermissions,
        ...globalPermissions.filter((permission) => resourceTypePermissions.includes(permission)),
      ]),
    ]
  }

  async getUserDetail({
    requestingUserId,
    targetUserId,
  }: {
    requestingUserId: string
    targetUserId: string
  }): Promise<{
    user: User
    globalRoles: ResolvedRole[]
    organizationMemberships: OrganizationMembershipModel[]
    projectMemberships: ProjectMembershipModel[]
    agentMemberships: AgentMembershipModel[]
    reviewCampaignMemberships: ReviewCampaignMembershipModel[]
    rolesById: Map<string, ResolvedRole>
  } | null> {
    const visibleUsers = await this.findVisibleUserIds(requestingUserId)
    if (visibleUsers.scope === "ids" && !visibleUsers.ids.includes(targetUserId)) {
      return null
    }

    const user = await this.userRepository.findOne({ where: { id: targetUserId } })
    if (!user) return null

    const [
      organizationMemberships,
      projectMemberships,
      agentMemberships,
      reviewCampaignMemberships,
      globalRoles,
    ] = await Promise.all([
      this.organizationMembershipsService
        .listMembershipsForUser(targetUserId)
        .then(sortOrganizationMembershipsByOrganizationName),
      this.projectMembershipsService
        .listMembershipsForUser(targetUserId)
        .then(sortProjectMembershipsByProjectName),
      this.agentMembershipsService
        .listMembershipsForUser(targetUserId)
        .then(sortAgentMembershipsByAgentName),
      this.reviewCampaignMembershipsService
        .listMembershipsForUser(targetUserId)
        .then(sortReviewCampaignMembershipsByCampaignName),
      this.permissionService.listGlobalRolesForUser(targetUserId),
    ])

    const membershipRoleIds = [
      ...listRoleIds([...organizationMemberships, ...projectMemberships, ...agentMemberships]),
      ...reviewCampaignMemberships.map((membership) => membership.membershipRole.roleId),
    ]
    const rolesById = await this.permissionService.listRolesById(membershipRoleIds)

    return {
      user,
      globalRoles,
      organizationMemberships,
      projectMemberships,
      agentMemberships,
      reviewCampaignMemberships,
      rolesById,
    }
  }

  async getRbacCatalog() {
    return this.permissionService.getCatalog()
  }

  /**
   * Users visible to the requesting user:
   * - `backoffice.user.read` held globally: the whole directory
   * - otherwise: self + members of resources granting `user.read`
   *   (org / project / agent memberships via PermissionService)
   */
  private async findVisibleUserIds(userId: string): Promise<ResourceIdsScope> {
    return this.permissionService.listUserIds(userId)
  }

  async addFeatureFlag({
    projectId,
    featureFlagKey,
  }: {
    projectId: string
    featureFlagKey: FeatureFlagKey
  }): Promise<void> {
    const project = await this.projectRepository.findOne({ where: { id: projectId } })
    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found`)
    }

    const existing = await this.featureFlagRepository.findOne({
      where: { projectId, featureFlagKey },
    })
    if (existing) {
      if (!existing.enabled) {
        existing.enabled = true
        await this.featureFlagRepository.save(existing)
      }
      return
    }
    const flag = this.featureFlagRepository.create({
      projectId,
      featureFlagKey,
      enabled: true,
    })
    await this.featureFlagRepository.save(flag)
  }

  async removeFeatureFlag({
    projectId,
    featureFlagKey,
  }: {
    projectId: string
    featureFlagKey: FeatureFlagKey
  }): Promise<void> {
    const project = await this.projectRepository.findOne({ where: { id: projectId } })
    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found`)
    }
    await this.featureFlagRepository.delete({ projectId, featureFlagKey })
  }
}
