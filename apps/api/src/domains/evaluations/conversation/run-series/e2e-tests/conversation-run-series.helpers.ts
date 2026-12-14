import type { EvaluationConversationDatasetRecord } from "../../datasets/records/evaluation-conversation-dataset-record.entity"
import {
  createDatasetWithRecords,
  type createRunWithConversationDataset,
} from "../../runs/e2e-tests/conversation-dataset.helpers"
import {
  EvaluationConversationRun,
  type EvaluationConversationRunStatus,
  type EvaluationConversationRunSummary,
} from "../../runs/evaluation-conversation-run.entity"
import { evaluationConversationRunFactory } from "../../runs/evaluation-conversation-run.factory"
import { EvaluationConversationRunRecord } from "../../runs/records/evaluation-conversation-run-record.entity"
import { evaluationConversationRunRecordFactory } from "../../runs/records/evaluation-conversation-run-record.factory"
import { EvaluationConversationRunSeries } from "../evaluation-conversation-run-series.entity"
import { evaluationConversationRunSeriesFactory } from "../evaluation-conversation-run-series.factory"

/** The repositories and the project to seed: typed from the helper of the runs. */
type Scope = Parameters<typeof createDatasetWithRecords>[0]

/** The agent and the version the runs ask. */
type AgentScope = Pick<
  Parameters<typeof createRunWithConversationDataset>[0],
  "agent" | "agentSettings"
>

/** A run of a seeded series: its status, and the average score of its summary when it has one. */
export type SeededSeriesRun = {
  status: EvaluationConversationRunStatus
  averageScore?: number | null
}

/**
 * A dataset of three records and a series over it with one run per given status, at the positions
 * 1 to N. A run with an average score gets a summary of the three records.
 */
export async function createSeriesWithRuns({
  getRepository,
  organization,
  project,
  agent,
  agentSettings,
  runs,
}: Scope & AgentScope & { runs: SeededSeriesRun[] }) {
  const { dataset, records: datasetRecords } = await createDatasetWithRecords({
    getRepository,
    organization,
    project,
  })
  const series = await getRepository(EvaluationConversationRunSeries).save(
    evaluationConversationRunSeriesFactory
      .transient({
        organization,
        project,
        agent,
        agentSettings,
        evaluationConversationDataset: dataset,
      })
      .build({
        repetitions: runs.length,
        datasetRecordIds: datasetRecords.map((record) => record.id),
      }),
  )
  const savedRuns: EvaluationConversationRun[] = []
  for (const [index, run] of runs.entries()) {
    const summary: EvaluationConversationRunSummary | null =
      run.averageScore === undefined
        ? null
        : {
            total: datasetRecords.length,
            graded: datasetRecords.length,
            errors: 0,
            running: 0,
            averageScore: run.averageScore,
          }
    savedRuns.push(
      await getRepository(EvaluationConversationRun).save(
        evaluationConversationRunFactory
          .transient({
            organization,
            project,
            agent,
            agentSettings,
            evaluationConversationDataset: dataset,
          })
          .build({
            seriesId: series.id,
            seriesPosition: index + 1,
            status: run.status,
            summary,
          }),
      ),
    )
  }
  return { dataset, datasetRecords, series, runs: savedRuns }
}

/** A graded record of a run for a record of its dataset. */
export function saveGradedRunRecord({
  getRepository,
  organization,
  project,
  run,
  datasetRecord,
  score,
}: Scope & {
  run: EvaluationConversationRun
  datasetRecord: EvaluationConversationDatasetRecord
  score: number
}) {
  return getRepository(EvaluationConversationRunRecord).save(
    evaluationConversationRunRecordFactory
      .transient({
        organization,
        project,
        evaluationConversationRun: run,
        evaluationConversationDatasetRecord: datasetRecord,
      })
      .build({ status: "graded", output: "An answer", score }),
  )
}
