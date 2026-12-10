import {
  type AgentParamsDto,
  type ConversationDatasetParamsDto,
  EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_DELETE_PERMISSION,
  EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION,
  EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION,
} from "@bayes-platform/eval-contracts"
import { useLingui } from "@lingui/react/macro"
import { useSuspenseQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import type { DatasetAction } from "@/components/shared/DatasetDialogs"
import { DatasetPageFrame, type DatasetTab } from "@/components/shared/DatasetPageFrame"
import { type EvaluationAgent, hasProjectPermission } from "@/features/agents"
import {
  ConversationRunsSection,
  RunEvaluationPanel,
  useConversationRunEndToasts,
} from "@/features/conversation-runs"
import { NO_SUBSET } from "@/lib/dataset-subsets"
import { projectConversationDatasetsQueryOptions } from "../api/queries"
import { ConversationDatasetDialogs } from "./ConversationDatasetDialogs"
import { ConversationRecordsSection } from "./ConversationRecordsSection"

export type ConversationDatasetPageProps = {
  agent: EvaluationAgent
  agentParams: AgentParamsDto
  datasetParams: ConversationDatasetParamsDto
  /** The tab shown: the dataset's records, or its runs. */
  tab: DatasetTab
  /** Whether the side panel that starts an evaluation shows: the `run` search param. */
  isStartingRun: boolean
  /**
   * The subset whose records show, which a new evaluation asks by default, or `NO_SUBSET` for the
   * records of none: the `subset` search param.
   */
  subsetId: string | null
  onSubsetChange: (subsetId: string | null) => void
}

/**
 * A conversation dataset: its name, which its owner changes, its records, all of them or those of
 * one of its subsets, and its runs, in two tabs, with the way to a new evaluation of the agent on
 * it or on one of its subsets.
 */
export function ConversationDatasetPage({
  agent,
  agentParams,
  datasetParams,
  tab,
  isStartingRun,
  subsetId,
  onSubsetChange,
}: ConversationDatasetPageProps) {
  const { t } = useLingui()
  const navigate = useNavigate()
  const { data: datasets } = useSuspenseQuery(
    projectConversationDatasetsQueryOptions(datasetParams),
  )
  const [action, setAction] = useState<DatasetAction | null>(null)
  useConversationRunEndToasts(agentParams, datasets)
  const dataset = datasets.find((candidate) => candidate.id === datasetParams.datasetId)
  // The loader found the dataset: it is missing only while its deletion leaves the page.
  if (!dataset) return null
  const can = (permission: string) => hasProjectPermission(agent.project, permission)
  const canUpdate = can(EVALUATION_CONVERSATION_DATASET_UPDATE_PERMISSION)
  const canRun = can(EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION) && dataset.recordCount > 0
  return (
    <DatasetPageFrame
      agentParams={agentParams}
      dataset={dataset}
      tab={tab}
      // The runs have many columns: the page takes all the width, on both tabs, as an extraction
      // dataset's does.
      isWide
      run={
        can(EVALUATION_CONVERSATION_RUN_CREATE_PERMISSION)
          ? { disabledReason: dataset.recordCount === 0 ? t`Add a record first.` : null }
          : null
      }
      runPanel={
        isStartingRun && canRun
          ? ({ id, onClose }) => (
              <RunEvaluationPanel
                // Another subset on the page starts the form again on it: the run asks what shows.
                key={subsetId ?? "all"}
                id={id}
                agent={agent}
                agentParams={agentParams}
                dataset={dataset}
                // A run asks the whole dataset or a subset: the records of no subset ask them all.
                defaultSubsetId={subsetId === NO_SUBSET ? null : subsetId}
                onClose={onClose}
              />
            )
          : null
      }
      onRename={canUpdate ? () => setAction({ kind: "rename", dataset }) : null}
      onDuplicate={
        can(EVALUATION_CONVERSATION_DATASET_CREATE_PERMISSION)
          ? () => setAction({ kind: "duplicate", dataset })
          : null
      }
      onDelete={
        can(EVALUATION_CONVERSATION_DATASET_DELETE_PERMISSION)
          ? () => setAction({ kind: "delete", dataset })
          : null
      }
    >
      {tab === "runs" ? (
        <ConversationRunsSection
          agentParams={agentParams}
          agentName={agent.name}
          dataset={datasetParams}
          subsets={dataset.subsets}
          canDelete={can(EVALUATION_CONVERSATION_RUN_DELETE_PERMISSION)}
        />
      ) : (
        <ConversationRecordsSection
          dataset={datasetParams}
          subsets={dataset.subsets}
          subsetId={subsetId}
          onSubsetChange={onSubsetChange}
          canEdit={canUpdate}
          canDeleteSubsets={can(EVALUATION_CONVERSATION_DATASET_DELETE_PERMISSION)}
        />
      )}
      <ConversationDatasetDialogs
        agentParams={agentParams}
        action={action}
        onClose={() => setAction(null)}
        onDeleted={() =>
          void navigate({
            to: "/o/$organizationId/p/$projectId/a/$agentId/evaluations",
            params: agentParams,
          })
        }
      />
    </DatasetPageFrame>
  )
}
