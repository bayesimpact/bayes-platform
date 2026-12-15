import { randomUUID } from "node:crypto"
import { Factory } from "fishery"
import type { Repository } from "typeorm"
import type { AllRepositories } from "@/common/test/test-transaction-manager"
import type { Agent } from "@/domains/agents/agent.entity"
import { agentFactory } from "@/domains/agents/agent.factory"
import type { ConversationAgentSession } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.entity"
import { conversationAgentSessionFactory } from "@/domains/agents/conversation-agent-sessions/conversation-agent-session.factory"
import { agentSettingsFactory } from "@/domains/agents/settings/agent.settings.factory"
import type { AgentSettings } from "@/domains/agents/settings/agent-settings.entity"
import type { AgentSubAgent } from "@/domains/agents/sub-agents/agent-sub-agent.entity"
import { agentSubAgentFactory } from "@/domains/agents/sub-agents/agent-sub-agent.factory"
import type { Document } from "@/domains/documents/document.entity"
import { documentFactory } from "@/domains/documents/document.factory"
import type { FeatureFlag } from "@/domains/feature-flags/feature-flag.entity"
import type { Project } from "@/domains/projects/project.entity"
import { projectFactory } from "@/domains/projects/project.factory"
import type { ResourceLibrary } from "@/domains/resource-libraries/resource-library.entity"
import {
  resourceLibraryFactory,
  saveResourceLibrary,
} from "@/domains/resource-libraries/resource-library.factory"
import type { User } from "@/domains/users/user.entity"
import { userFactory } from "@/domains/users/user.factory"
import type { ExtractionAgentSession } from "../agents/extraction-agent-sessions/extraction-agent-session.entity"
import { extractionAgentSessionFactory } from "../agents/extraction-agent-sessions/extraction-agent-session.factory"
import {
  agentMembershipFactory,
  saveAgentMembership,
} from "../agents/memberships/agent-membership.factory"
import type { AgentMembershipFixture } from "../agents/memberships/agent-membership.types"
import type { AgentMessage } from "../agents/shared/agent-session-messages/agent-message.entity"
import { agentMessageFactory } from "../agents/shared/agent-session-messages/agent-messages.factory"
import {
  projectMembershipFactory,
  saveProjectMembership,
} from "../projects/memberships/project-membership.factory"
import type { ProjectMembershipFixture } from "../projects/memberships/project-membership.types"
import {
  organizationMembershipFactory,
  saveOrgMembership,
} from "./memberships/organization-membership.factory"
import type { OrganizationMembershipFixture } from "./memberships/organization-membership.types"
import type { Organization } from "./organization.entity"

export const organizationFactory = Factory.define<Organization>(({ sequence, params }) => {
  const now = new Date()
  return {
    id: params.id || randomUUID(),
    name: params.name || `Test Organization ${sequence}`,
    createdAt: params.createdAt || now,
    updatedAt: params.updatedAt || now,
    deletedAt: null,
    projects: params.projects || [],
    conversationAgentSessions: params.conversationAgentSessions || [],
    agentMessageFeedbacks: params.agentMessageFeedbacks || [],
  } satisfies Organization
})

type OrganizationParams = {
  organization?: Partial<Organization>
  user?: Partial<User>
  organizationMembership?: Partial<OrganizationMembershipFixture>
}

type OrganizationReturnType = {
  organization: Organization
  user: User
  organizationMembership: OrganizationMembershipFixture
}
export function buildOrganizationWithOwner(
  params: OrganizationParams = {},
): OrganizationReturnType {
  const organization = organizationFactory.build(params.organization)
  const user = userFactory.build(params.user)
  const organizationMembership = organizationMembershipFactory
    .withRoles("org_owner")
    .transient({ user, organization })
    .build(params.organizationMembership)

  return { organization, user, organizationMembership }
}

export async function createOrganizationWithOwner(
  repositories: AllRepositories,
  params: OrganizationParams = {},
): Promise<OrganizationReturnType> {
  const { organization, user, organizationMembership } = buildOrganizationWithOwner(params)

  await Promise.all([
    repositories.userRepository.save(user),
    repositories.organizationRepository.save(organization),
  ])
  await saveOrgMembership({ repositories, membership: organizationMembership })

  return { organization, user, organizationMembership }
}

type ProjectParams = OrganizationParams & {
  project?: Partial<Project>
  projectMembership?: Partial<ProjectMembershipFixture>
}
type ProjectReturnType = OrganizationReturnType & {
  project: Project
  projectMembership: ProjectMembershipFixture
}
export async function createOrganizationWithProject(
  repositories: AllRepositories,
  params: ProjectParams = {},
): Promise<ProjectReturnType> {
  const data = await createOrganizationWithOwner(repositories, params)
  const { organization, user } = data

  const project = projectFactory.transient({ organization }).build(params.project)
  await repositories.projectRepository.save(project)

  const projectMembership = projectMembershipFactory
    .withRoles("project_owner")
    .transient({ user, project })
    .build(params.projectMembership)
  await saveProjectMembership({ repositories, membership: projectMembership })

  return { ...data, projectMembership, project }
}

/**
 * Project roles of an owner who also evaluates: `project_owner` grants no evaluation permission,
 * `project_evaluator` does.
 */
export const OWNER_EVALUATOR_PROJECT_MEMBERSHIP: Partial<ProjectMembershipFixture> = {
  roleKeys: ["project_owner", "project_evaluator"],
}

type AgentParams = ProjectParams & {
  agent?: Partial<Agent>
  agentMembership?: Partial<AgentMembershipFixture>
  agentSettings?: Partial<AgentSettings>
  withLiveConversationAgentSession?: true
}
type AgentReturnType = ProjectReturnType & {
  agent: Agent
  agentSettings: AgentSettings
  agentMembership: AgentMembershipFixture
  agentResourceLibraries: ResourceLibrary[]
  conversationAgentSession?: ConversationAgentSession
}
export async function createOrganizationWithAgent(
  repositories: AllRepositories,
  params: AgentParams = {},
): Promise<AgentReturnType> {
  const data = await createOrganizationWithProject(repositories, params)
  const { organization, user, project } = data

  const resourceLibrary = resourceLibraryFactory.transient({ organization, project }).build()
  await saveResourceLibrary(repositories, resourceLibrary)

  const agent = agentFactory
    .transient({ project, organization })
    .build({ ...params.agent, resourceLibraries: [resourceLibrary] })
  await repositories.agentRepository.save(agent)
  const agentSettings = agentSettingsFactory
    .transient({ project, organization, agent })
    .build(withProductionDefault(params.agentSettings))
  await repositories.agentSettingsRepository.save(agentSettings)
  const agentMembership = agentMembershipFactory
    .withRoles("agent_owner")
    .transient({ user, agent })
    .build(params.agentMembership)
  await saveAgentMembership({ repositories, membership: agentMembership })

  let conversationAgentSession: ConversationAgentSession | undefined
  if (params.withLiveConversationAgentSession) {
    conversationAgentSession = conversationAgentSessionFactory
      .transient({
        organization,
        project,
        agent,
        user,
      })
      .live()
      .build()
    await repositories.conversationAgentSessionRepository.save(conversationAgentSession)
  }

  return {
    ...data,
    agent,
    agentSettings,
    agentMembership,
    agentResourceLibraries: [resourceLibrary],
    ...(conversationAgentSession && { conversationAgentSession }),
  }
}
type AgentSessionParams = AgentParams & {
  agentSession?: Partial<ConversationAgentSession> | Partial<ExtractionAgentSession>
  document?: Partial<Document>
  agentSettings?: Partial<AgentSettings>
}
type AgentSessionReturnType<T> = AgentReturnType & {
  agentSession: T
  document?: Document
}
export async function createOrganizationWithAgentSession<T extends Agent["type"]>({
  repositories,
  params = {},
  agentType,
}: {
  repositories: AllRepositories
  params?: AgentSessionParams
  agentType: T
}): Promise<
  AgentSessionReturnType<
    T extends "conversation"
      ? ConversationAgentSession
      : T extends "extraction"
        ? ExtractionAgentSession
        : never
  >
> {
  const data = await createOrganizationWithAgent(repositories, {
    ...params,
    agent: { ...params.agent, type: agentType },
  })
  const { organization, user, agent, agentSettings, project } = data

  switch (agentType) {
    case "conversation": {
      const agentSession = conversationAgentSessionFactory
        .transient({ organization, project, user, agent })
        .build(params.agentSession)
      await repositories.conversationAgentSessionRepository.save(agentSession)

      // @ts-expect-error
      return { ...data, agentSession }
    }

    case "extraction": {
      const document = documentFactory.transient({ organization, project }).build(params.document)
      await repositories.documentRepository.save(document)
      const agentSession = extractionAgentSessionFactory
        .transient({ organization, project, user, agent, agentSettings, document })
        .build(params.agentSession as Partial<ExtractionAgentSession> | undefined)
      await repositories.extractionAgentSessionRepository.save(agentSession)

      // @ts-expect-error
      return { ...data, agentSession, document }
    }

    default:
      throw new Error(`Unsupported agent type: ${agentType}`)
  }
}

type AgentMessageParams = AgentSessionParams & {
  agentMessage?: Partial<AgentMessage>
}
type AgentMessageReturnType<T extends Agent["type"]> = AgentSessionReturnType<
  T extends "conversation"
    ? ConversationAgentSession
    : T extends "extraction"
      ? ExtractionAgentSession
      : never
> & {
  agentMessage: AgentMessage
}
export async function createOrganizationWithAgentMessage<T extends Agent["type"]>({
  repositories,
  params = {},
  agentType,
}: {
  repositories: AllRepositories
  params?: AgentMessageParams
  agentType: T
}): Promise<AgentMessageReturnType<T>> {
  if (agentType === "extraction") {
    throw new Error("Extraction agents do not support agent messages")
  }

  const data = await createOrganizationWithAgentSession({ repositories, params, agentType })
  const { organization, project, agentSession, agentSettings } = data

  if (!agentSession) {
    throw new Error("Agent session is required to create an agent message")
  }

  const agentMessage = agentMessageFactory
    .transient({
      organization,
      project,
      session: agentSession as ConversationAgentSession,
      agentSettings,
    })
    .build(params.agentMessage)
  await repositories.agentMessageRepository.save(agentMessage)

  return { ...data, agentMessage, agentSession }
}

type DocumentParams = ProjectParams & {
  document?: Partial<Document>
}
type DocumentReturnType = ProjectReturnType & {
  document: Document
}
export async function createOrganizationWithDocument(
  repositories: AllRepositories,
  params: DocumentParams = {},
): Promise<DocumentReturnType> {
  const data = await createOrganizationWithProject(repositories, params)
  const { organization, project } = data

  const document = documentFactory.transient({ organization, project }).build(params.document)
  await repositories.documentRepository.save(document)

  return { ...data, document }
}

type AgentAndSubAgentsParams = ProjectParams & {
  agent?: Partial<Agent>
  agentSettings?: Partial<AgentSettings>
  subAgents?: {
    subAgent?: Partial<Agent>
    subAgentSettings?: Partial<AgentSettings>
    agentSubAgent?: Partial<AgentSubAgent>
  }[]
}
type AgentAndSubAgentsReturnType = ProjectReturnType & {
  agent: Agent
  agentSettings: AgentSettings
  subAgents: SubAgentItem[]
}

type SubAgentItem = {
  subAgent: Agent
  subAgentSettings: AgentSettings
  agentSubAgent: AgentSubAgent
}

export async function addFeature({
  featureFlagRepository,
  projectId,
  featureFlagKey,
}: {
  featureFlagRepository: Repository<FeatureFlag>
  projectId: string
  featureFlagKey: string
}) {
  const existingFlag = await featureFlagRepository.findOne({
    where: { projectId, featureFlagKey },
  })
  if (!existingFlag) {
    await featureFlagRepository.save(
      featureFlagRepository.create({
        projectId,
        featureFlagKey,
        enabled: true,
      }),
    )
  } else {
    await featureFlagRepository.save({ ...existingFlag, enabled: true })
  }
}
export async function createOrganizationWithAgentAndSubAgents(
  repositories: AllRepositories,
  params: AgentAndSubAgentsParams = {},
): Promise<AgentAndSubAgentsReturnType> {
  const data = await createOrganizationWithProject(repositories, params)
  const { organization, project } = data

  await addFeature({
    featureFlagRepository: repositories.featureFlagRepository,
    projectId: project.id,
    featureFlagKey: "agent-orchestration",
  })

  const agent = agentFactory.transient({ project, organization }).build(params.agent)
  await repositories.agentRepository.save(agent)

  const agentSettings = agentSettingsFactory
    .transient({ project, organization, agent })
    .build(withProductionDefault(params.agentSettings))
  await repositories.agentSettingsRepository.save(agentSettings)

  const subAgents: SubAgentItem[] = []
  if (params.subAgents && params.subAgents.length > 0) {
    for (const sub of params.subAgents) {
      const subAgent = agentFactory.transient({ project, organization }).build(sub.subAgent)
      await repositories.agentRepository.save(subAgent)

      const subAgentSettings = agentSettingsFactory
        .transient({ project, organization, agent: subAgent })
        .build(withProductionDefault(sub.subAgentSettings))
      await repositories.agentSettingsRepository.save(subAgentSettings)

      const agentSubAgent = agentSubAgentFactory
        .transient({ organization, project, childAgent: subAgent, parentAgent: agent })
        .build(sub.agentSubAgent)
      await repositories.agentSubAgentRepository.save(agentSubAgent)

      subAgents.push({ subAgent, subAgentSettings, agentSubAgent })
    }
  } else {
    const subAgent = agentFactory.transient({ project, organization }).build()
    await repositories.agentRepository.save(subAgent)

    const subAgentSettings = agentSettingsFactory
      .transient({ project, organization, agent: subAgent })
      .production()
      .build()
    await repositories.agentSettingsRepository.save(subAgentSettings)

    const agentSubAgent = agentSubAgentFactory
      .transient({ organization, project, childAgent: subAgent, parentAgent: agent })
      .build()
    await repositories.agentSubAgentRepository.save(agentSubAgent)

    subAgents.push({ subAgent, subAgentSettings, agentSubAgent })
  }

  return {
    ...data,
    agent,
    agentSettings,
    subAgents,
  }
}

/**
 * The agent's only revision is in production once it is saved, as the API makes it on the first
 * save. A draft or an archived revision is not.
 */
function withProductionDefault(
  agentSettings: Partial<AgentSettings> | undefined,
): Partial<AgentSettings> {
  return {
    isProduction: !agentSettings?.isDraft && !agentSettings?.isArchived,
    ...agentSettings,
  }
}
