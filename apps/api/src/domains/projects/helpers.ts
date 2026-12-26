import {
  type FeatureFlagKey,
  type FeatureFlagsDto,
  isProjectPermission,
  type MyProjectDto,
  type ProjectAgentSessionCategoryDto,
  type ProjectDto,
  type TimeType,
} from "@bayes-platform/api-contracts"
import type { FeatureFlag } from "../feature-flags/feature-flag.entity"
import type { ProjectModel } from "./project.model"

export function toProjectDto(project: ProjectModel): ProjectDto {
  return {
    id: project.id,
    name: project.name,
    organizationId: project.organizationId,
    createdAt: project.createdAt.getTime() as TimeType,
    updatedAt: project.updatedAt.getTime() as TimeType,
    featureFlags: project.featureFlags as FeatureFlagKey[],
    conversationRetentionDays: project.conversationRetentionDays,
    conversationStorage: project.conversationStorage,
    agentSessionCategories: project.agentSessionCategories.map(toProjectAgentSessionCategoryDto),
    permissions: project.permissions.filter(isProjectPermission),
  }
}

export function toMyProjectDto(project: ProjectModel): MyProjectDto {
  return {
    id: project.id,
    name: project.name,
    organizationId: project.organizationId,
    featureFlags: project.featureFlags as FeatureFlagKey[],
    permissions: project.permissions,
  }
}

function toProjectAgentSessionCategoryDto(projectAgentSessionCategory: {
  id: string
  name: string
  description: string | null
  revision: number
  isUsedInConversation: boolean
}): ProjectAgentSessionCategoryDto {
  return {
    id: projectAgentSessionCategory.id,
    name: projectAgentSessionCategory.name,
    description: projectAgentSessionCategory.description,
    revision: projectAgentSessionCategory.revision,
    isUsedInConversation: projectAgentSessionCategory.isUsedInConversation,
  }
}

function _toFeatureFlagsDto(featureFlags: FeatureFlag[]): FeatureFlagsDto {
  return (
    featureFlags
      ?.filter((flag) => flag.enabled)
      .map((flag) => flag.featureFlagKey as FeatureFlagKey) ?? []
  )
}
