import {
  AgentModel,
  AgentModelDisplayNames,
  AgentModelToAgentProvider,
  AgentProviderVendors,
  BACKOFFICE_AGENT_READ_PERMISSION,
  BACKOFFICE_ORGANIZATION_READ_PERMISSION,
  BACKOFFICE_PROJECT_READ_PERMISSION,
  BACKOFFICE_PROJECT_UPDATE_PERMISSION,
  DocumentsRagMode,
  isSpeechModel,
  listSpeechModels,
  type ReviewCampaignMembershipRole,
  SpeechModel,
  SpeechModelCatalog,
  supportsVertexLocations,
  type TermsDocumentType,
  type TimeType,
  type VertexLocation,
} from "@bayes-platform/api-contracts"
import { faker } from "@faker-js/faker"
import { Factory } from "fishery"
import type {
  AgentRevisionLosingZone,
  AppManifest,
  BackofficeAgentConversationReviewer,
  BackofficeAgentDetail,
  BackofficeAgentListItem,
  BackofficeAgentMember,
  BackofficeAgentModelOption,
  BackofficeOrganization,
  BackofficeOrganizationDetail,
  BackofficeOrganizationMember,
  BackofficeOrganizationProject,
  BackofficeProject,
  BackofficeProjectAgent,
  BackofficeProjectDetail,
  BackofficeProjectListItem,
  BackofficeProjectMember,
  BackofficeRbacCatalog,
  BackofficeUser,
  BackofficeUserAgentMembership,
  BackofficeUserDetail,
  BackofficeUserGlobalRole,
  BackofficeUserOrganizationMembership,
  BackofficeUserProjectMembership,
  BackofficeUserReviewCampaignMembership,
  CustomModel,
  CustomModelType,
  MaintenanceJob,
  MaintenanceJobRun,
  PaginatedBackofficeAgents,
  PaginatedBackofficeOrganizations,
  PaginatedBackofficeProjects,
  PaginatedBackofficeUsers,
  ProjectModel,
  ProjectSpeechModel,
  TermsDocuments,
} from "./backoffice.models"

type BackofficeProjectTransientParams = {
  organization: BackofficeOrganization
}

class BackofficeProjectFactory extends Factory<
  BackofficeProject,
  BackofficeProjectTransientParams
> {}

export const backofficeProjectFactory = BackofficeProjectFactory.define(
  ({ params, transientParams }) => {
    const { organization } = transientParams
    if (!organization) {
      throw new Error(
        "Organization must be provided in transient params to build a BackofficeProject",
      )
    }
    return {
      id: params.id ?? faker.string.uuid(),
      name: params.name ?? faker.commerce.productName(),
      organizationId: organization.id,
      createdAt: (params.createdAt ?? faker.date.past().getTime()) as TimeType,
      updatedAt: (params.updatedAt ?? faker.date.recent().getTime()) as TimeType,
      featureFlags: params.featureFlags ?? [],
    }
  },
)

class BackofficeAgentListItemFactory extends Factory<BackofficeAgentListItem> {}

export const backofficeAgentListItemFactory = BackofficeAgentListItemFactory.define(
  ({ params }) => ({
    id: params.id ?? faker.string.uuid(),
    name: params.name ?? "Helpful Assistant",
    type: params.type ?? "conversation",
    projectId: params.projectId ?? faker.string.uuid(),
    projectName: params.projectName ?? faker.commerce.productName(),
    createdAt: (params.createdAt ?? faker.date.past().getTime()) as TimeType,
    isPublished: params.isPublished ?? true,
    settings:
      params.settings === null
        ? null
        : {
            model: params.settings?.model ?? AgentModel.Gemini35Flash,
            customModelId: params.settings?.customModelId ?? null,
            customModelName: params.settings?.customModelName ?? null,
            hasDocumentSearch: params.settings?.hasDocumentSearch ?? true,
          },
    hasMcpServers: params.hasMcpServers ?? false,
    hasIntegration: params.hasIntegration ?? false,
  }),
)

class BackofficeAgentMemberFactory extends Factory<BackofficeAgentMember> {}

export const backofficeAgentMemberFactory = BackofficeAgentMemberFactory.define(({ params }) => ({
  userId: params.userId ?? faker.string.uuid(),
  userEmail: params.userEmail ?? faker.internet.email().toLowerCase(),
  userName: params.userName ?? faker.person.fullName(),
  role: params.role ?? "member",
}))

class BackofficeAgentDetailFactory extends Factory<BackofficeAgentDetail> {}

export const backofficeAgentDetailFactory = BackofficeAgentDetailFactory.define(({ params }) => ({
  id: params.id ?? faker.string.uuid(),
  name: params.name ?? "Helpful Assistant",
  projectId: params.projectId ?? faker.string.uuid(),
  projectName: params.projectName ?? faker.commerce.productName(),
  organizationId: params.organizationId ?? faker.string.uuid(),
  organizationName: params.organizationName ?? faker.company.name(),
  createdAt: (params.createdAt ?? faker.date.past().getTime()) as TimeType,
  configuration: {
    type: params.configuration?.type ?? "conversation",
    isPublished: params.configuration?.isPublished ?? true,
    settings:
      params.configuration?.settings === null
        ? null
        : {
            model: params.configuration?.settings?.model ?? AgentModel.Gemini35Flash,
            customModelId: params.configuration?.settings?.customModelId ?? null,
            customModelName: params.configuration?.settings?.customModelName ?? null,
            documentsRagMode:
              params.configuration?.settings?.documentsRagMode ?? DocumentsRagMode.All,
            documentTagNames: (params.configuration?.settings?.documentTagNames ?? []) as string[],
          },
    mcpServerNames: (params.configuration?.mcpServerNames ?? []) as string[],
    integrationMode: params.configuration?.integrationMode ?? null,
    isPublicPageEnabled: params.configuration?.isPublicPageEnabled ?? false,
  },
  members: params.members ?? [],
  conversationReviewers: params.conversationReviewers ?? [],
}))

class BackofficeAgentConversationReviewerFactory extends Factory<BackofficeAgentConversationReviewer> {}

export const backofficeAgentConversationReviewerFactory =
  BackofficeAgentConversationReviewerFactory.define(({ params }) => {
    const firstName = faker.person.firstName()
    const lastName = faker.person.lastName()
    return {
      userId: params.userId ?? faker.string.uuid(),
      email: params.email ?? faker.internet.email({ firstName, lastName }).toLowerCase(),
      name: params.name ?? `${firstName} ${lastName}`,
      grantedAt: (params.grantedAt ?? faker.date.recent().getTime()) as TimeType,
    }
  })

class PaginatedBackofficeAgentsFactory extends Factory<PaginatedBackofficeAgents> {}

export const paginatedBackofficeAgentsFactory = PaginatedBackofficeAgentsFactory.define(
  ({ params }) => {
    const agents = (params.agents ?? []) as BackofficeAgentListItem[]
    return {
      agents,
      total: params.total ?? agents.length,
      page: params.page ?? 0,
      limit: params.limit ?? 10,
      modelOptions: (params.modelOptions as BackofficeAgentModelOption[] | undefined) ?? [],
    }
  },
)

class BackofficeProjectListItemFactory extends Factory<BackofficeProjectListItem> {}

export const backofficeProjectListItemFactory = BackofficeProjectListItemFactory.define(
  ({ params }) => ({
    id: params.id ?? faker.string.uuid(),
    name: params.name ?? faker.commerce.productName(),
    organizationId: params.organizationId ?? faker.string.uuid(),
    organizationName: params.organizationName ?? faker.company.name(),
    createdAt: (params.createdAt ?? faker.date.past().getTime()) as TimeType,
    featureFlags: params.featureFlags ?? [],
    permissions: params.permissions ?? [
      BACKOFFICE_PROJECT_READ_PERMISSION,
      BACKOFFICE_PROJECT_UPDATE_PERMISSION,
    ],
  }),
)

class BackofficeProjectMemberFactory extends Factory<BackofficeProjectMember> {}

export const backofficeProjectMemberFactory = BackofficeProjectMemberFactory.define(
  ({ params }) => ({
    userId: params.userId ?? faker.string.uuid(),
    userEmail: params.userEmail ?? faker.internet.email().toLowerCase(),
    userName: params.userName ?? faker.person.fullName(),
    role: params.role ?? "member",
  }),
)

class BackofficeProjectAgentFactory extends Factory<BackofficeProjectAgent> {}

export const backofficeProjectAgentFactory = BackofficeProjectAgentFactory.define(({ params }) => ({
  id: params.id ?? faker.string.uuid(),
  name: params.name ?? "Helpful Assistant",
  permissions: params.permissions ?? [BACKOFFICE_AGENT_READ_PERMISSION],
}))

class BackofficeProjectDetailFactory extends Factory<BackofficeProjectDetail> {}

export const backofficeProjectDetailFactory = BackofficeProjectDetailFactory.define(
  ({ params }) => ({
    id: params.id ?? faker.string.uuid(),
    name: params.name ?? faker.commerce.productName(),
    organization: {
      id: params.organization?.id ?? faker.string.uuid(),
      name: params.organization?.name ?? faker.company.name(),
      permissions: params.organization?.permissions ?? [BACKOFFICE_ORGANIZATION_READ_PERMISSION],
    },
    createdAt: (params.createdAt ?? faker.date.past().getTime()) as TimeType,
    featureFlags: params.featureFlags ?? [],
    permissions: params.permissions ?? [
      BACKOFFICE_PROJECT_READ_PERMISSION,
      BACKOFFICE_PROJECT_UPDATE_PERMISSION,
    ],
    members: params.members ?? [],
    hiddenMemberCount: params.hiddenMemberCount ?? 0,
    agents: params.agents ?? [],
  }),
)

class PaginatedBackofficeProjectsFactory extends Factory<PaginatedBackofficeProjects> {}

export const paginatedBackofficeProjectsFactory = PaginatedBackofficeProjectsFactory.define(
  ({ params }) => {
    const projects = params.projects ?? []
    return {
      projects,
      total: params.total ?? projects.length,
      page: params.page ?? 0,
      limit: params.limit ?? 10,
    }
  },
)

class BackofficeOrganizationFactory extends Factory<BackofficeOrganization> {}

export const backofficeOrganizationFactory = BackofficeOrganizationFactory.define(({ params }) => ({
  id: params.id ?? faker.string.uuid(),
  name: params.name ?? faker.company.name(),
  createdAt: (params.createdAt ?? faker.date.past().getTime()) as TimeType,
}))

class BackofficeOrganizationMemberFactory extends Factory<BackofficeOrganizationMember> {}

export const backofficeOrganizationMemberFactory = BackofficeOrganizationMemberFactory.define(
  ({ params }) => ({
    userId: params.userId ?? faker.string.uuid(),
    userEmail: params.userEmail ?? faker.internet.email().toLowerCase(),
    userName: params.userName ?? faker.person.fullName(),
    role: params.role ?? "member",
  }),
)

class BackofficeOrganizationProjectFactory extends Factory<BackofficeOrganizationProject> {}

export const backofficeOrganizationProjectFactory = BackofficeOrganizationProjectFactory.define(
  ({ params }) => ({
    id: params.id ?? faker.string.uuid(),
    name: params.name ?? faker.commerce.productName(),
    featureFlags: params.featureFlags ?? [],
  }),
)

class BackofficeOrganizationDetailFactory extends Factory<BackofficeOrganizationDetail> {}

export const backofficeOrganizationDetailFactory = BackofficeOrganizationDetailFactory.define(
  ({ params }) => ({
    id: params.id ?? faker.string.uuid(),
    name: params.name ?? faker.company.name(),
    createdAt: (params.createdAt ?? faker.date.past().getTime()) as TimeType,
    members: params.members ?? [],
    projects: params.projects ?? [],
  }),
)

class BackofficeUserFactory extends Factory<BackofficeUser> {}

export const backofficeUserFactory = BackofficeUserFactory.define(({ params }) => {
  const firstName = faker.person.firstName()
  const lastName = faker.person.lastName()
  return {
    id: params.id ?? faker.string.uuid(),
    email: params.email ?? faker.internet.email({ firstName, lastName }).toLowerCase(),
    name: params.name ?? `${firstName} ${lastName}`,
    createdAt: (params.createdAt ?? faker.date.past().getTime()) as TimeType,
    globalRoles: params.globalRoles ?? [],
  }
})

class PaginatedBackofficeUsersFactory extends Factory<PaginatedBackofficeUsers> {}

export const paginatedBackofficeUsersFactory = PaginatedBackofficeUsersFactory.define(
  ({ params }) => {
    const users = params.users ?? []
    return {
      users,
      total: params.total ?? users.length,
      page: params.page ?? 0,
      limit: params.limit ?? 10,
    }
  },
)

class PaginatedBackofficeOrganizationsFactory extends Factory<PaginatedBackofficeOrganizations> {}

export const paginatedBackofficeOrganizationsFactory =
  PaginatedBackofficeOrganizationsFactory.define(({ params }) => {
    const organizations = params.organizations ?? []
    return {
      organizations,
      total: params.total ?? organizations.length,
      page: params.page ?? 0,
      limit: params.limit ?? 10,
    }
  })

type OrganizationMembershipTransientParams = {
  organization: BackofficeOrganization
}

class BackofficeUserOrganizationMembershipFactory extends Factory<
  BackofficeUserOrganizationMembership,
  OrganizationMembershipTransientParams
> {}

export const backofficeUserOrganizationMembershipFactory =
  BackofficeUserOrganizationMembershipFactory.define(({ params, transientParams }) => {
    const { organization } = transientParams
    if (!organization) {
      throw new Error(
        "Organization must be provided in transient params to build a BackofficeUserOrganizationMembership",
      )
    }
    return {
      organizationId: params.organizationId ?? organization.id,
      organizationName: params.organizationName ?? organization.name,
      role: params.role ?? "member",
      roleKey: params.roleKey ?? "org_member",
      permissions: params.permissions ?? ["organization.read"],
    }
  })

type ProjectMembershipTransientParams = {
  project: BackofficeProject
}

class BackofficeUserProjectMembershipFactory extends Factory<
  BackofficeUserProjectMembership,
  ProjectMembershipTransientParams
> {}

export const backofficeUserProjectMembershipFactory = BackofficeUserProjectMembershipFactory.define(
  ({ params, transientParams }) => {
    const { project } = transientParams
    if (!project) {
      throw new Error(
        "Project must be provided in transient params to build a BackofficeUserProjectMembership",
      )
    }
    return {
      projectId: params.projectId ?? project.id,
      projectName: params.projectName ?? project.name,
      role: params.role ?? "member",
      roleKey: params.roleKey ?? "project_member",
      permissions: params.permissions ?? ["project.read"],
    }
  },
)

class BackofficeUserAgentMembershipFactory extends Factory<BackofficeUserAgentMembership> {}

export const backofficeUserAgentMembershipFactory = BackofficeUserAgentMembershipFactory.define(
  ({ params }) => ({
    agentId: params.agentId ?? faker.string.uuid(),
    agentName: params.agentName ?? faker.commerce.productName(),
    role: params.role ?? "member",
    roleKey: params.roleKey ?? "agent_member",
    permissions: params.permissions ?? ["agent.read"],
  }),
)

/** The grants of the two review campaign roles, as the RBAC catalog holds them. */
const REVIEW_CAMPAIGN_ROLE_GRANTS: Record<
  ReviewCampaignMembershipRole,
  { roleKey: string; permissions: string[] }
> = {
  tester: {
    roleKey: "review_campaign_tester",
    permissions: [
      "review_campaign.read",
      "review_campaign.tester_session.read",
      "review_campaign.tester_session.create",
      "review_campaign.tester_session.delete",
      "review_campaign.tester_feedback.create",
      "review_campaign.tester_feedback.update",
      "review_campaign.tester_survey.read",
      "review_campaign.tester_survey.create",
      "review_campaign.tester_survey.update",
      "project.read",
      "agent.conversation.session.read",
      "agent.conversation.session.create",
      "project.agent_message_feedback.create",
    ],
  },
  reviewer: {
    roleKey: "review_campaign_reviewer",
    permissions: [
      "review_campaign.read",
      "review_campaign.reviewer_session.read",
      "review_campaign.reviewer_review.create",
      "review_campaign.reviewer_review.update",
      "review_campaign.report.read",
      "project.read",
    ],
  },
}

class BackofficeUserReviewCampaignMembershipFactory extends Factory<BackofficeUserReviewCampaignMembership> {}

/** Defaults the role key and permissions to the grants of the membership's role. */
export const backofficeUserReviewCampaignMembershipFactory =
  BackofficeUserReviewCampaignMembershipFactory.define(({ params }) => {
    const role = params.role ?? "tester"
    return {
      campaignId: params.campaignId ?? faker.string.uuid(),
      campaignName: params.campaignName ?? faker.lorem.words({ min: 2, max: 4 }),
      projectId: params.projectId ?? faker.string.uuid(),
      role,
      roleKey: params.roleKey ?? REVIEW_CAMPAIGN_ROLE_GRANTS[role].roleKey,
      permissions: params.permissions ?? [...REVIEW_CAMPAIGN_ROLE_GRANTS[role].permissions],
    }
  })

class BackofficeUserDetailFactory extends Factory<BackofficeUserDetail> {}

export const backofficeUserDetailFactory = BackofficeUserDetailFactory.define(({ params }) => {
  const firstName = faker.person.firstName()
  const lastName = faker.person.lastName()
  return {
    id: params.id ?? faker.string.uuid(),
    email: params.email ?? faker.internet.email({ firstName, lastName }).toLowerCase(),
    name: params.name ?? `${firstName} ${lastName}`,
    createdAt: (params.createdAt ?? faker.date.past().getTime()) as TimeType,
    globalRoles: params.globalRoles ?? [],
    organizationMemberships: params.organizationMemberships ?? [],
    projectMemberships: params.projectMemberships ?? [],
    agentMemberships: params.agentMemberships ?? [],
    reviewCampaignMemberships: params.reviewCampaignMemberships ?? [],
  }
})

class BackofficeUserGlobalRoleFactory extends Factory<BackofficeUserGlobalRole> {}

export const backofficeUserGlobalRoleFactory = BackofficeUserGlobalRoleFactory.define(
  ({ params }) => ({
    key: params.key ?? "platform_staff",
    name: params.name ?? "Platform Staff",
    permissions: params.permissions ?? ["backoffice.project.read", "backoffice.read", "trace.read"],
  }),
)

class BackofficeRbacCatalogFactory extends Factory<BackofficeRbacCatalog> {}

export const backofficeRbacCatalogFactory = BackofficeRbacCatalogFactory.define(({ params }) => ({
  roles: params.roles ?? [
    {
      key: "platform_staff",
      name: "Platform Staff",
      scopeType: "global" as const,
      permissions: ["backoffice.project.read", "backoffice.read", "trace.read"],
    },
    {
      key: "platform_superadmin",
      name: "Platform Superadmin",
      scopeType: "global" as const,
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
    },
    {
      key: "org_owner",
      name: "Organization Owner",
      scopeType: "organization" as const,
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
    },
    {
      key: "org_admin",
      name: "Organization Admin",
      scopeType: "organization" as const,
      permissions: [
        "organization.read",
        "organization.update",
        "project.create",
        "user.read",
        "backoffice.organization.read",
        "backoffice.project.read",
        "backoffice.agent.read",
      ],
    },
    {
      key: "org_member",
      name: "Organization Member",
      scopeType: "organization" as const,
      permissions: ["organization.read"],
    },
    {
      key: "project_owner",
      name: "Project Owner",
      scopeType: "project" as const,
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
        "document_source.read",
        "document_source.create",
        "document_source.update",
        "document_source.delete",
        "user.read",
        "backoffice.project.read",
        "backoffice.project.update",
        "backoffice.agent.read",
      ],
    },
    {
      key: "project_admin",
      name: "Project Admin",
      scopeType: "project" as const,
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
        "document_source.read",
        "document_source.create",
        "document_source.update",
        "document_source.delete",
        "user.read",
        "backoffice.project.read",
        "backoffice.project.update",
        "backoffice.agent.read",
      ],
    },
    {
      key: "project_member",
      name: "Project Member",
      scopeType: "project" as const,
      permissions: ["project.read"],
    },
    {
      key: "agent_owner",
      name: "Agent Owner",
      scopeType: "agent" as const,
      permissions: [
        "agent.read",
        "agent.update",
        "agent.delete",
        "user.read",
        "backoffice.agent.read",
      ],
    },
    {
      key: "agent_admin",
      name: "Agent Admin",
      scopeType: "agent" as const,
      permissions: [
        "agent.read",
        "agent.update",
        "agent.delete",
        "user.read",
        "backoffice.agent.read",
      ],
    },
    {
      key: "agent_member",
      name: "Agent Member",
      scopeType: "agent" as const,
      permissions: ["agent.read"],
    },
    {
      key: "review_campaign_tester",
      name: "Review Campaign Tester",
      scopeType: "review_campaign" as const,
      permissions: [
        "review_campaign.read",
        "review_campaign.tester_session.read",
        "review_campaign.tester_session.create",
        "project.read",
        "agent.conversation.session.read",
      ],
    },
    {
      key: "review_campaign_reviewer",
      name: "Review Campaign Reviewer",
      scopeType: "review_campaign" as const,
      permissions: [
        "review_campaign.read",
        "review_campaign.reviewer_session.read",
        "review_campaign.report.read",
        "project.read",
      ],
    },
  ],
  permissions: params.permissions ?? [
    { key: "agent.create", description: "Create agents in a project" },
    { key: "agent.delete", description: "Delete an agent" },
    { key: "agent.read", description: "See an agent" },
    { key: "agent.update", description: "Update an agent" },
    { key: "backoffice.agent.read", description: "See agents in the backoffice" },
    { key: "backoffice.app.manage", description: "Manage app definitions in the backoffice" },
    { key: "backoffice.organization.read", description: "See organizations in the backoffice" },
    { key: "backoffice.project.read", description: "See projects in the backoffice" },
    {
      key: "backoffice.project.update",
      description: "Mutate a project from the backoffice (e.g. feature flags)",
    },
    { key: "backoffice.read", description: "Access /backoffice routes" },
    { key: "backoffice.terms.update", description: "Manage terms documents" },
    { key: "backoffice.user.read", description: "See every user in the backoffice" },
    { key: "document.create", description: "Create documents in a project" },
    { key: "document.delete", description: "Delete a document" },
    { key: "document.read", description: "See a document" },
    { key: "document.update", description: "Update a document" },
    { key: "document_source.create", description: "Register a document feed on a project" },
    { key: "document_source.delete", description: "Delete a document feed" },
    { key: "document_source.read", description: "See document feeds in a project" },
    { key: "document_source.update", description: "Update a document feed" },
    { key: "organization.create", description: "Create organizations" },
    { key: "organization.delete", description: "Delete an organization" },
    { key: "organization.read", description: "See an organization" },
    { key: "organization.update", description: "Update an organization" },
    { key: "project.create", description: "Create projects in an organization" },
    { key: "project.delete", description: "Delete a project" },
    { key: "project.read", description: "See a project" },
    { key: "project.update", description: "Update a project" },
    { key: "trace.read", description: "See trace links" },
    { key: "user.read", description: "See the users who are members of a resource" },
  ],
}))

function termsDocument(type: TermsDocumentType) {
  return {
    type,
    url: faker.internet.url(),
    version: faker.number.int({ min: 1, max: 10 }),
    updatedAt: faker.date.recent().getTime() as TimeType,
  }
}

class TermsDocumentsFactory extends Factory<TermsDocuments> {}

export const termsDocumentsFactory = TermsDocumentsFactory.define(({ params }) => ({
  generalConditions: { ...termsDocument("general_conditions"), ...params.generalConditions },
  privacyPolicy: { ...termsDocument("privacy_policy"), ...params.privacyPolicy },
  aiUsagePolicy: { ...termsDocument("ai_usage_policy"), ...params.aiUsagePolicy },
}))

class AppManifestFactory extends Factory<AppManifest> {}

export const appManifestFactory = AppManifestFactory.define(({ params, sequence }) => ({
  id: params.id ?? faker.string.uuid(),
  name: params.name ?? "Helpful Assistant",
  slug: params.slug ?? `helpful-assistant-${sequence}`,
  description: params.description ?? "A generic assistant used in tests.",
  logoUrl: params.logoUrl ?? null,
  grantablePermissions: params.grantablePermissions ?? ["document.read", "document.create"],
  allowedRedirectUris: params.allowedRedirectUris ?? [
    "http://localhost:3100/auth/bayes/callback",
    "https://app.example.com/auth/bayes/callback",
  ],
  appUrl: params.appUrl ?? null,
  listedInCatalog: params.listedInCatalog ?? false,
  installInstructions: params.installInstructions ?? null,
  createdAt: (params.createdAt ?? faker.date.past().getTime()) as TimeType,
}))

class MaintenanceJobRunFactory extends Factory<MaintenanceJobRun> {}

export const maintenanceJobRunFactory = MaintenanceJobRunFactory.define(({ params }) => {
  const state = params.state ?? "completed"
  const requestedAt = params.requestedAt ?? faker.date.recent().getTime()
  const isFinished = state === "completed" || state === "failed"
  return {
    state,
    requestedAt: requestedAt as TimeType,
    finishedAt: (params.finishedAt ??
      (isFinished ? requestedAt + 60_000 : null)) as TimeType | null,
    progress: params.progress
      ? { done: params.progress.done ?? 0, total: params.progress.total ?? 0 }
      : state === "waiting"
        ? null
        : { done: 3, total: isFinished ? 3 : 8 },
    summary: params.summary ?? (state === "completed" ? "3 items migrated." : null),
    error: params.error ?? (state === "failed" ? "Connection lost while migrating." : null),
  }
})

class MaintenanceJobFactory extends Factory<MaintenanceJob> {}

export const maintenanceJobFactory = MaintenanceJobFactory.define(({ params, sequence }) => ({
  key: params.key ?? `sample-maintenance-job-${sequence}`,
  title: params.title ?? "Sample maintenance job",
  description:
    params.description ?? "Moves sample records to their new shape, across every organization.",
  remainingCount: params.remainingCount ?? 8,
  remainingSummary: params.remainingSummary ?? "8 records in 3 projects",
  lastRun: params.lastRun ? maintenanceJobRunFactory.build(params.lastRun) : null,
}))

const SELF_HOSTED_SAMPLE_MODELS: readonly string[] = [
  AgentModel.Gemma4_26B,
  AgentModel.Gemma4_31B,
  AgentModel.MedGemma10_27B,
  AgentModel.MistralSmall32_24B,
  AgentModel.Qwen38_27B,
]

class ProjectModelFactory extends Factory<ProjectModel> {}

/** A platform model in a workspace that follows the default: hosted on, self-hosted off. */
export const projectModelFactory = ProjectModelFactory.define(({ params }) => {
  const model = params.model ?? AgentModel.Gemini35Flash
  const selfHosted = params.selfHosted ?? SELF_HOSTED_SAMPLE_MODELS.includes(model)
  const provider = params.provider ?? AgentModelToAgentProvider[model as AgentModel] ?? "VERTEX-3"
  return {
    model,
    name: params.name ?? AgentModelDisplayNames[model as AgentModel] ?? model,
    vendor:
      params.vendor ??
      AgentProviderVendors[provider as keyof typeof AgentProviderVendors] ??
      provider,
    provider,
    selfHosted,
    enabled: params.enabled ?? !selfHosted,
    customized: params.customized ?? false,
    retirement:
      params.retirement?.date && params.retirement.replacement
        ? { date: params.retirement.date, replacement: params.retirement.replacement }
        : null,
    servedOutsideEu: params.servedOutsideEu ?? false,
    locations:
      params.locations !== undefined
        ? ((params.locations as VertexLocation[] | null) ?? null)
        : supportsVertexLocations(model)
          ? ["eu" as const]
          : null,
  }
})

class AgentRevisionLosingZoneFactory extends Factory<AgentRevisionLosingZone> {}

/** A saved version of an agent, run in the EU, that a change of zones would leave with none. */
export const agentRevisionLosingZoneFactory = AgentRevisionLosingZoneFactory.define(
  ({ params, sequence }) => ({
    agentId: params.agentId ?? faker.string.uuid(),
    agentName: params.agentName ?? `Helpful Assistant ${sequence}`,
    revision: params.revision ?? sequence,
    revisionName: params.revisionName ?? null,
    isDraft: params.isDraft ?? false,
    isProduction: params.isProduction ?? false,
    isArchived: params.isArchived ?? false,
    location: params.location ?? "eu",
  }),
)

class ProjectSpeechModelFactory extends Factory<ProjectSpeechModel> {}

/**
 * A speech model of the platform in a workspace that follows the default: off. Its name, vendor
 * and task come from the catalog of the code.
 */
export const projectSpeechModelFactory = ProjectSpeechModelFactory.define(({ params }) => {
  const model = params.model ?? SpeechModel.WhisperLargeV3Turbo
  const metadata = isSpeechModel(model) ? SpeechModelCatalog[model] : undefined
  return {
    model,
    name: params.name ?? metadata?.displayName ?? model,
    vendor: params.vendor ?? metadata?.vendor ?? model,
    task: params.task ?? metadata?.task ?? ("transcription" as ProjectSpeechModel["task"]),
    enabled: params.enabled ?? false,
    customized: params.customized ?? false,
    hasPlatformServer: params.hasPlatformServer ?? true,
  }
})

/** The speech models of the code, as the backoffice lists them for a workspace. */
export const buildProjectSpeechModels = (): ProjectSpeechModel[] =>
  listSpeechModels().map((model) => projectSpeechModelFactory.build({ model }))

/** The provider and task of a base model: a speech model has a task, a text model a provider. */
const kindOfBaseModel = (model: string) =>
  isSpeechModel(model)
    ? { provider: null, task: SpeechModelCatalog[model].task }
    : { provider: AgentModelToAgentProvider[model as AgentModel] ?? "GEMMA", task: null }

class CustomModelFactory extends Factory<CustomModel> {}

export const customModelFactory = CustomModelFactory.define(({ params, sequence }) => {
  const baseModel = params.baseModel ?? AgentModel.Gemma4_26B
  const kind = kindOfBaseModel(baseModel)
  const provider = params.provider !== undefined ? params.provider : kind.provider
  return {
    id: params.id ?? faker.string.uuid(),
    name: params.name ?? `Sample model ${sequence}`,
    baseModel,
    provider,
    task: params.task !== undefined ? params.task : kind.task,
    vendor:
      params.vendor ??
      (isSpeechModel(baseModel)
        ? SpeechModelCatalog[baseModel].vendor
        : provider
          ? (AgentProviderVendors[provider as keyof typeof AgentProviderVendors] ?? provider)
          : baseModel),
    baseUrl: params.baseUrl ?? `https://vllm-${sequence}.example.org/v1`,
    hasApiKey: params.hasApiKey ?? true,
    servedModelName: params.servedModelName ?? null,
    agentCount: params.agentCount ?? 0,
    createdAt: (params.createdAt ?? faker.date.recent().getTime()) as TimeType,
  }
})

class CustomModelTypeFactory extends Factory<CustomModelType> {}

export const customModelTypeFactory = CustomModelTypeFactory.define(({ params }) => {
  const model = params.model ?? AgentModel.Gemma4_26B
  const kind = kindOfBaseModel(model)
  return {
    model,
    provider: params.provider !== undefined ? params.provider : kind.provider,
    task: params.task !== undefined ? params.task : kind.task,
  }
})

/**
 * The types of the code a custom model can run, as the backoffice offers them: the self-hosted
 * models, then the speech models.
 */
export const buildCustomModelTypes = (): CustomModelType[] =>
  [...SELF_HOSTED_SAMPLE_MODELS, ...listSpeechModels()].map((model) =>
    customModelTypeFactory.build({ model }),
  )
