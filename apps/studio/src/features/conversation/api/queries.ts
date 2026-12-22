import type {
  AgentParamsDto,
  ConversationParamsDto,
  ProjectParamsDto,
} from "@bayes-platform/studio-contracts"
import {
  StudioAgentSettingsRoutes,
  StudioAgentsRoutes,
  StudioConversationsRoutes,
} from "@bayes-platform/studio-contracts"
import { queryOptions } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { keepChosenRevisionAmong } from "../playground-version"
import { playgroundKeys } from "./keys"

/**
 * The versions of an agent's settings the playground can run: the draft first, when there is
 * one, then the saved versions, newest first. Each read drops the choice of a version the
 * agent no longer has.
 */
export const agentVersionsQueryOptions = (agent: AgentParamsDto) =>
  queryOptions({
    queryKey: playgroundKeys.versions(agent.agentId),
    queryFn: async ({ signal }) => {
      const versions = await apiRequest(StudioAgentsRoutes.getVersions, { params: agent, signal })
      keepChosenRevisionAmong(
        agent.agentId,
        versions.map((version) => version.revision),
      )
      return [...versions].sort(
        (first, second) =>
          Number(second.isDraft) - Number(first.isDraft) || second.revision - first.revision,
      )
    },
  })

/**
 * The settings revision that wrote each reply of a conversation, by message id. A reply being
 * written is not in it yet: the chat's `onReplySettled` reads it again once the reply is saved.
 */
export const messageRevisionsQueryOptions = (conversation: ConversationParamsDto) =>
  queryOptions({
    queryKey: playgroundKeys.messageRevisions(conversation.agentSessionId),
    queryFn: async ({ signal }) => {
      const messages = await apiRequest(StudioConversationsRoutes.getMessageRevisions, {
        params: conversation,
        signal,
      })
      return new Map(
        messages.flatMap((message) =>
          message.agentRevision === undefined
            ? []
            : [[message.id, { revision: message.agentRevision, agentId: message.agentId }]],
        ),
      )
    },
  })

/**
 * The tags of a project's documents, by name: the settings list them, and a new conversation
 * offers those of its document tag filter. One query for both, so a tag created in the settings
 * shows in the playground at once.
 */
export const documentTagsQueryOptions = (project: ProjectParamsDto) =>
  queryOptions({
    queryKey: playgroundKeys.documentTags(project.projectId),
    queryFn: async ({ signal }) => {
      const tags = await apiRequest(StudioAgentSettingsRoutes.getDocumentTags, {
        params: project,
        signal,
      })
      return [...tags].sort((first, second) => first.name.localeCompare(second.name))
    },
  })
