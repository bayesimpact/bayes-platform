import type { AgentParamsDto } from "@bayes-platform/eval-contracts"
import { Trans } from "@lingui/react/macro"
import { useNavigate } from "@tanstack/react-router"
import { type DatasetAction, DatasetDialogs } from "@/components/shared/DatasetDialogs"
import {
  useCreateConversationDataset,
  useDeleteConversationDataset,
  useDuplicateConversationDataset,
  useRenameConversationDataset,
} from "../api/mutations"

export type ConversationDatasetDialogsProps = {
  /** The agent whose pages show the datasets: its project holds them, and its page opens a copy. */
  agentParams: AgentParamsDto
  /** The action under way, or `null` while no dialog shows. */
  action: DatasetAction | null
  onClose: () => void
  /** Called once a dataset is deleted, for a page that showed it to leave. */
  onDeleted?: () => void
}

/**
 * The dialogs that create, rename, duplicate and delete a conversation dataset. A copy opens once
 * it exists.
 */
export function ConversationDatasetDialogs({
  agentParams,
  action,
  onClose,
  onDeleted,
}: ConversationDatasetDialogsProps) {
  const navigate = useNavigate()
  const duplicateDataset = useDuplicateConversationDataset(agentParams)
  return (
    <DatasetDialogs
      action={action}
      onClose={onClose}
      onDeleted={onDeleted}
      createDescription={<Trans>A dataset holds the questions an evaluation asks the agent.</Trans>}
      createDataset={useCreateConversationDataset(agentParams)}
      renameDataset={useRenameConversationDataset(agentParams)}
      duplicate={{
        mutation: duplicateDataset,
        onDuplicated: (datasetId) =>
          void navigate({
            to: "/o/$organizationId/p/$projectId/a/$agentId/evaluations/$datasetId",
            params: { ...agentParams, datasetId },
          }),
      }}
      deleteDataset={useDeleteConversationDataset(agentParams)}
    />
  )
}
