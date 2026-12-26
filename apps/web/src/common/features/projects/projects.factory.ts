import { faker } from "@faker-js/faker"
import { Factory } from "fishery"
import type { LegacyMembershipRole } from "@/common/features/memberships/membership-roles"
import type { Organization } from "@/common/features/organizations/organizations.models"
import type {
  MyProject,
  Project,
  ProjectAgentSessionCategory,
  ProjectAgentSessionCategoryRevision,
  RetentionSweepRun,
} from "./projects.models"

type ProjectTransientParams = {
  organization: Organization
}

class ProjectFactory extends Factory<Project, ProjectTransientParams> {}

export const projectFactory = ProjectFactory.define(({ params, transientParams }) => {
  const { organization } = transientParams

  if (!organization) {
    throw new Error("Organization is required to create a project")
  }

  return {
    id: params.id ?? faker.string.uuid(),
    name: params.name ?? faker.commerce.productName(),
    organizationId: organization.id,
    createdAt: params.createdAt ?? faker.date.past().getTime(),
    updatedAt: params.updatedAt ?? faker.date.recent().getTime(),
    featureFlags: params.featureFlags ?? [],
    conversationRetentionDays: params.conversationRetentionDays ?? 30,
    conversationStorage: params.conversationStorage ?? "keep",
    agentSessionCategories: params.agentSessionCategories ?? [],
    permissions: params.permissions ?? [],
  }
})

type MyProjectTransientParams = {
  organization: Organization
  role: LegacyMembershipRole
}

const MEMBER_PERMISSIONS = ["project.read", "desk.ui.read"]

const ADMIN_PERMISSIONS = [
  ...MEMBER_PERMISSIONS,
  "studio.ui.read",
  "evaluation.ui.read",
  "project.member.update",
  "project.member.delete",
  "project.review_campaign.member.invite",
  "project.review_campaign.member.delete",
  "agent.create",
  "evaluation.conversation.dataset.create",
  "evaluation.conversation.dataset.update",
]

function permissionsForRole(role: LegacyMembershipRole): string[] {
  return role === "member" ? MEMBER_PERMISSIONS : ADMIN_PERMISSIONS
}

class MyProjectFactory extends Factory<MyProject, MyProjectTransientParams> {}

export const myProjectFactory = MyProjectFactory.define(({ params, transientParams }) => {
  const { organization, role } = transientParams

  if (!organization) {
    throw new Error("Organization is required to create a project")
  }

  return {
    id: params.id ?? faker.string.uuid(),
    name: params.name ?? faker.commerce.productName(),
    organizationId: organization.id,
    featureFlags: params.featureFlags ?? [],
    permissions: params.permissions ?? permissionsForRole(role ?? "member"),
  }
})

const AGENT_SESSION_CATEGORY_NAMES = [
  "Billing",
  "Support",
  "Onboarding",
  "Sales",
  "Operations",
  "Research",
]

class ProjectAgentSessionCategoryFactory extends Factory<ProjectAgentSessionCategory> {}

export const projectAgentSessionCategoryFactory = ProjectAgentSessionCategoryFactory.define(
  ({ params }) => ({
    id: params.id ?? faker.string.uuid(),
    name: params.name ?? faker.helpers.arrayElement(AGENT_SESSION_CATEGORY_NAMES),
    description: params.description ?? null,
    revision: params.revision ?? 1,
    isUsedInConversation: params.isUsedInConversation ?? false,
  }),
)

class ProjectAgentSessionCategoryRevisionFactory extends Factory<ProjectAgentSessionCategoryRevision> {}

export const projectAgentSessionCategoryRevisionFactory =
  ProjectAgentSessionCategoryRevisionFactory.define(({ params, sequence }) => ({
    id: params.id ?? faker.string.uuid(),
    revision: params.revision ?? sequence,
    name: params.name ?? faker.helpers.arrayElement(AGENT_SESSION_CATEGORY_NAMES),
    description: params.description ?? null,
    createdAt: params.createdAt ?? faker.date.recent().getTime(),
    createdByName:
      params.createdByName === undefined ? faker.person.fullName() : params.createdByName,
  }))

class RetentionSweepRunFactory extends Factory<RetentionSweepRun> {}

export const retentionSweepRunFactory = RetentionSweepRunFactory.define(({ params, sequence }) => {
  const purgedCount = params.purgedCount ?? faker.number.int({ min: 0, max: 40 })
  return {
    id: params.id ?? faker.string.uuid(),
    ranAt: params.ranAt ?? faker.date.recent({ days: sequence }).getTime(),
    purgedCount,
    status: params.status ?? "OK",
    report: params.report ?? `- Conversations purged: ${purgedCount}\n- Embed sessions purged: 0`,
  }
})
