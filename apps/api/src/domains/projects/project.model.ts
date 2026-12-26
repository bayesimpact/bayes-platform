import type { ConversationStorageDto } from "@bayes-platform/api-contracts"
import { ModelWithPermissions } from "@/common/models/model-with-permissions"
import type { Project } from "./project.entity"

type ProjectAgentSessionCategory = {
  id: string
  name: string
  description: string | null
  revision: number
  isUsedInConversation: boolean
}

type ProjectModelProps = {
  id: string
  organizationId: string
  name: string
  createdAt: Date
  updatedAt: Date
  featureFlags: string[]
  conversationRetentionDays: number
  conversationStorage: ConversationStorageDto
  agentSessionCategories: ProjectAgentSessionCategory[]
}

export class ProjectModel extends ModelWithPermissions {
  readonly id: string
  readonly organizationId: string
  readonly name: string
  readonly createdAt: Date
  readonly updatedAt: Date
  /** Keys of the enabled feature flags. */
  readonly featureFlags: string[]
  /** GDPR retention in days; always set. */
  readonly conversationRetentionDays: number
  /** What is kept of the conversations of the public. */
  readonly conversationStorage: ConversationStorageDto
  readonly agentSessionCategories: ProjectAgentSessionCategory[]

  constructor(props: ProjectModelProps, permissions: readonly string[]) {
    super(permissions)
    this.id = props.id
    this.organizationId = props.organizationId
    this.name = props.name
    this.createdAt = props.createdAt
    this.updatedAt = props.updatedAt
    this.featureFlags = props.featureFlags
    this.conversationRetentionDays = props.conversationRetentionDays
    this.conversationStorage = props.conversationStorage
    this.agentSessionCategories = props.agentSessionCategories
  }

  /** `categoryIdsInUse`: the project categories a conversation carries. */
  static fromEntity(
    project: Project,
    permissions: readonly string[],
    categoryIdsInUse: ReadonlySet<string> = new Set(),
  ): ProjectModel {
    return new ProjectModel(
      {
        id: project.id,
        organizationId: project.organizationId,
        name: project.name,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
        featureFlags: (project.featureFlags ?? [])
          .filter((featureFlag) => featureFlag.enabled)
          .map((featureFlag) => featureFlag.featureFlagKey),
        conversationRetentionDays: project.conversationRetentionDays,
        conversationStorage: project.conversationStorage,
        agentSessionCategories: (project.projectAgentSessionCategories ?? []).map((category) => ({
          id: category.id,
          name: category.name,
          description: category.description,
          revision: category.revision,
          isUsedInConversation: categoryIdsInUse.has(category.id),
        })),
      },
      permissions,
    )
  }
}
