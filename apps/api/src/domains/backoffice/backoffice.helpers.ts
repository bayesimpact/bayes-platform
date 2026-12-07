import type {
  BackofficeAgentDetailDto,
  BackofficeAgentListItemDto,
  BackofficeAgentMemberDto,
  BackofficeOrganizationDetailDto,
  BackofficeOrganizationDto,
  BackofficeOrganizationMemberDto,
  BackofficeOrganizationProjectDto,
  BackofficeProjectAgentDto,
  BackofficeProjectDetailDto,
  BackofficeProjectDto,
  BackofficeProjectListItemDto,
  BackofficeProjectMemberDto,
  BackofficeUserAgentMembershipDto,
  BackofficeUserDetailDto,
  BackofficeUserDto,
  BackofficeUserGlobalRoleDto,
  BackofficeUserOrganizationMembershipDto,
  BackofficeUserProjectMembershipDto,
  BackofficeUserReviewCampaignMembershipDto,
  FeatureFlagKey,
  FeatureFlagsDto,
  TimeType,
} from "@bayes-platform/api-contracts"
import type { Agent } from "@/domains/agents/agent.entity"
import type {
  BackofficeAgentConfigurationRecord,
  BackofficeAgentListRecord,
} from "@/domains/agents/agent.repository"
import type { AgentConversationReviewerRecord } from "@/domains/agents/conversation-reviewers/agent-conversation-reviewer.repository"
import type { AgentMembershipModel } from "@/domains/agents/memberships/agent-membership.model"
import type { FeatureFlag } from "@/domains/feature-flags/feature-flag.entity"
import type { OrganizationMembershipModel } from "@/domains/organizations/memberships/organization-membership.model"
import type { Organization } from "@/domains/organizations/organization.entity"
import type { ProjectMembershipModel } from "@/domains/projects/memberships/project-membership.model"
import type { Project } from "@/domains/projects/project.entity"
import { toMembershipRoleDto } from "@/domains/rbac/membership-roles"
import type { ResourceIdsScope } from "@/domains/rbac/permission.service"
import type { ResolvedRole } from "@/domains/rbac/permission.types"
import { unionRolePermissions } from "@/domains/rbac/union-role-permissions"
import type { User } from "@/domains/users/user.entity"
import type { ReviewCampaignMembershipModel } from "../review-campaigns/memberships/review-campaign-membership.model"

function toFeatureFlagsDto(featureFlags: FeatureFlag[] | undefined): FeatureFlagsDto {
  return (
    featureFlags
      ?.filter((flag) => flag.enabled)
      .map((flag) => flag.featureFlagKey as FeatureFlagKey) ?? []
  )
}

export function toBackofficeProjectDto(project: Project): BackofficeProjectDto {
  return {
    id: project.id,
    name: project.name,
    organizationId: project.organizationId,
    createdAt: project.createdAt.getTime() as TimeType,
    updatedAt: project.updatedAt.getTime() as TimeType,
    featureFlags: toFeatureFlagsDto(project.featureFlags),
  }
}

export function toBackofficeOrganizationDto(organization: Organization): BackofficeOrganizationDto {
  return {
    id: organization.id,
    name: organization.name,
    createdAt: organization.createdAt.getTime() as TimeType,
  }
}

export function toBackofficeOrganizationDetailDto(
  organization: Organization,
  members: OrganizationMembershipModel[],
  projects: Project[],
): BackofficeOrganizationDetailDto {
  return {
    id: organization.id,
    name: organization.name,
    createdAt: organization.createdAt.getTime() as TimeType,
    members: members.map(
      (membership): BackofficeOrganizationMemberDto => ({
        userId: membership.userId,
        userEmail: membership.user?.email ?? "",
        userName: membership.user?.name ?? null,
        roles: membership.roles.map(toMembershipRoleDto),
      }),
    ),
    projects: projects.map(
      (project): BackofficeOrganizationProjectDto => ({
        id: project.id,
        name: project.name,
        featureFlags: toFeatureFlagsDto(project.featureFlags),
      }),
    ),
  }
}

export function toBackofficeAgentListItemDto(
  agent: BackofficeAgentListRecord,
): BackofficeAgentListItemDto {
  return { ...agent, createdAt: agent.createdAt.getTime() as TimeType }
}

export function toBackofficeAgentDetailDto(
  agent: Agent & {
    project?: {
      id: string
      name: string
      organizationId?: string
      organization?: { id: string; name: string }
    }
  },
  configuration: BackofficeAgentConfigurationRecord,
  members: AgentMembershipModel[],
  conversationReviewers: AgentConversationReviewerRecord[],
): BackofficeAgentDetailDto {
  return {
    id: agent.id,
    name: agent.name,
    projectId: agent.project?.id ?? "",
    projectName: agent.project?.name ?? "",
    organizationId: agent.project?.organization?.id ?? agent.project?.organizationId ?? "",
    organizationName: agent.project?.organization?.name ?? "",
    createdAt: agent.createdAt.getTime() as TimeType,
    configuration,
    conversationReviewers: conversationReviewers.map((reviewer) => ({
      userId: reviewer.userId,
      email: reviewer.email,
      name: reviewer.name,
      grantedAt: reviewer.grantedAt.getTime() as TimeType,
    })),
    members: members.map(
      (membership): BackofficeAgentMemberDto => ({
        userId: membership.userId,
        userEmail: membership.user?.email ?? "",
        userName: membership.user?.name ?? null,
        roles: membership.roles.map(toMembershipRoleDto),
      }),
    ),
  }
}

export function toBackofficeProjectListItemDto({
  project,
  permissions,
}: {
  project: Project & { organization?: { name: string } }
  permissions: string[]
}): BackofficeProjectListItemDto {
  return {
    id: project.id,
    name: project.name,
    organizationId: project.organizationId,
    organizationName: project.organization?.name ?? "",
    createdAt: project.createdAt.getTime() as TimeType,
    featureFlags: toFeatureFlagsDto(project.featureFlags),
    permissions,
  }
}

export function toBackofficeProjectDetailDto({
  project,
  permissions,
  organizationPermissions,
  members,
  visibleUsers,
  agents,
}: {
  project: Project & { organization?: { name: string } }
  permissions: string[]
  organizationPermissions: string[]
  members: ProjectMembershipModel[]
  visibleUsers: ResourceIdsScope
  agents: { agent: Agent; permissions: string[] }[]
}): BackofficeProjectDetailDto {
  // reading the project does not grant reading its members: a member the caller cannot read as a
  // user is left out, so the page cannot be used to list users
  const readableMembers = members.filter(
    (membership) => visibleUsers.scope === "all" || visibleUsers.ids.includes(membership.userId),
  )
  return {
    id: project.id,
    name: project.name,
    organization: {
      id: project.organizationId,
      name: project.organization?.name ?? "",
      permissions: organizationPermissions,
    },
    createdAt: project.createdAt.getTime() as TimeType,
    featureFlags: toFeatureFlagsDto(project.featureFlags),
    permissions,
    members: readableMembers.map(
      (membership): BackofficeProjectMemberDto => ({
        userId: membership.userId,
        userEmail: membership.user?.email ?? "",
        userName: membership.user?.name ?? null,
        roles: membership.roles.map(toMembershipRoleDto),
      }),
    ),
    hiddenMemberCount: members.length - readableMembers.length,
    agents: agents.map(
      ({ agent, permissions }): BackofficeProjectAgentDto => ({
        id: agent.id,
        name: agent.name,
        permissions,
      }),
    ),
  }
}

export function toBackofficeUserDto(
  user: User,
  globalRoles: { key: string; name: string }[],
): BackofficeUserDto {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt.getTime() as TimeType,
    globalRoles,
  }
}

export function toBackofficeUserOrganizationMembershipDto(
  membership: OrganizationMembershipModel,
  rolesById: ReadonlyMap<string, ResolvedRole>,
): BackofficeUserOrganizationMembershipDto {
  return {
    organizationId: membership.organizationId,
    organizationName: membership.organization?.name ?? "",
    roles: membership.roles.map(toMembershipRoleDto),
    permissions: unionRolePermissions(membership.roles, rolesById),
  }
}

export function toBackofficeUserProjectMembershipDto(
  membership: ProjectMembershipModel,
  rolesById: ReadonlyMap<string, ResolvedRole>,
): BackofficeUserProjectMembershipDto {
  return {
    projectId: membership.projectId,
    projectName: membership.project?.name ?? "",
    roles: membership.roles.map(toMembershipRoleDto),
    permissions: unionRolePermissions(membership.roles, rolesById),
  }
}

export function toBackofficeUserAgentMembershipDto(
  membership: AgentMembershipModel,
  rolesById: ReadonlyMap<string, ResolvedRole>,
): BackofficeUserAgentMembershipDto {
  return {
    agentId: membership.agentId,
    agentName: membership.agent?.name ?? "",
    roles: membership.roles.map(toMembershipRoleDto),
    permissions: unionRolePermissions(membership.roles, rolesById),
  }
}

/** One entry per campaign, in the order of `memberships`, with the user's roles on it. */
export function toBackofficeUserReviewCampaignMembershipDtos(
  memberships: ReviewCampaignMembershipModel[],
  rolesById: ReadonlyMap<string, ResolvedRole>,
): BackofficeUserReviewCampaignMembershipDto[] {
  const membershipsByCampaignId = new Map<string, ReviewCampaignMembershipModel[]>()
  for (const membership of memberships) {
    const campaignMemberships = membershipsByCampaignId.get(membership.campaignId)
    if (campaignMemberships) campaignMemberships.push(membership)
    else membershipsByCampaignId.set(membership.campaignId, [membership])
  }

  return [...membershipsByCampaignId.values()].flatMap((campaignMemberships) => {
    const [first] = campaignMemberships
    if (!first) return []
    const roles = campaignMemberships.map((membership) => membership.membershipRole)
    return [
      {
        campaignId: first.campaignId,
        campaignName: first.campaign?.name ?? "",
        projectId: first.projectId,
        roles: roles.map(toMembershipRoleDto),
        permissions: unionRolePermissions(roles, rolesById),
      },
    ]
  })
}

export function toBackofficeUserGlobalRoleDto(role: ResolvedRole): BackofficeUserGlobalRoleDto {
  return {
    key: role.key,
    name: role.name,
    permissions: role.permissions,
  }
}

export function toBackofficeUserDetailDto(
  user: User,
  globalRoles: ResolvedRole[],
  organizationMemberships: OrganizationMembershipModel[],
  projectMemberships: ProjectMembershipModel[],
  agentMemberships: AgentMembershipModel[],
  reviewCampaignMemberships: ReviewCampaignMembershipModel[],
  rolesById: Map<string, ResolvedRole>,
): BackofficeUserDetailDto {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt.getTime() as TimeType,
    globalRoles: globalRoles.map(toBackofficeUserGlobalRoleDto),
    organizationMemberships: organizationMemberships.map((membership) =>
      toBackofficeUserOrganizationMembershipDto(membership, rolesById),
    ),
    projectMemberships: projectMemberships.map((membership) =>
      toBackofficeUserProjectMembershipDto(membership, rolesById),
    ),
    agentMemberships: agentMemberships.map((membership) =>
      toBackofficeUserAgentMembershipDto(membership, rolesById),
    ),
    reviewCampaignMemberships: toBackofficeUserReviewCampaignMembershipDtos(
      reviewCampaignMemberships,
      rolesById,
    ),
  }
}
