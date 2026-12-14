import type { EvaluationExtractionDatasetRecord } from "../../datasets/records/evaluation-extraction-dataset-record.entity"
import { createDatasetWithCsvRecords } from "../../runs/e2e-tests/csv-dataset.helpers"
import {
  EvaluationExtractionRun,
  type EvaluationExtractionRunKeyMapping,
  type EvaluationExtractionRunStatus,
  type EvaluationExtractionRunSummary,
} from "../../runs/evaluation-extraction-run.entity"
import { evaluationExtractionRunFactory } from "../../runs/evaluation-extraction-run.factory"
import {
  EvaluationExtractionRunRecord,
  type EvaluationExtractionRunRecordComparison,
} from "../../runs/records/evaluation-extraction-run-record.entity"
import { evaluationExtractionRunRecordFactory } from "../../runs/records/evaluation-extraction-run-record.factory"
import { EvaluationExtractionRunSeries } from "../evaluation-extraction-run-series.entity"
import { evaluationExtractionRunSeriesFactory } from "../evaluation-extraction-run-series.factory"

/** The repositories and the project to seed: typed from the helper of the datasets. */
type Scope = Parameters<typeof createDatasetWithCsvRecords>[0]

/** The agent and the version the runs ask. */
type AgentScope = {
  agent: Parameters<typeof evaluationExtractionRunFactory.transient>[0]["agent"]
  agentSettings: Parameters<typeof evaluationExtractionRunFactory.transient>[0]["agentSettings"]
}

/** The key mapping of a seeded series: the `answer` field, compared with its column. */
export const SERIES_KEY_MAPPING: EvaluationExtractionRunKeyMapping = [
  { agentOutputKey: "answer", datasetColumnId: "col-answer", mode: "scored" },
]

/** A run of a seeded series: its status, and how many of its three records matched perfectly. */
export type SeededSeriesRun = {
  status: EvaluationExtractionRunStatus
  perfectMatches?: number
}

/**
 * A dataset of three records and a series over it with one run per given status, at the
 * positions 1 to N. A run with a number of perfect matches gets a summary of the three records.
 */
export async function createSeriesWithRuns({
  getRepository,
  organization,
  project,
  agent,
  agentSettings,
  runs,
}: Scope & AgentScope & { runs: SeededSeriesRun[] }) {
  const { dataset, records: datasetRecords } = await createDatasetWithCsvRecords({
    getRepository,
    organization,
    project,
  })
  const series = await getRepository(EvaluationExtractionRunSeries).save(
    evaluationExtractionRunSeriesFactory
      .transient({
        organization,
        project,
        agent,
        agentSettings,
        evaluationExtractionDataset: dataset,
      })
      .build({
        repetitions: runs.length,
        keyMapping: SERIES_KEY_MAPPING,
        datasetRecordIds: datasetRecords.map((record) => record.id),
      }),
  )
  const savedRuns: EvaluationExtractionRun[] = []
  for (const [index, run] of runs.entries()) {
    const summary: EvaluationExtractionRunSummary | null =
      run.perfectMatches === undefined
        ? null
        : {
            total: datasetRecords.length,
            perfectMatches: run.perfectMatches,
            mismatches: datasetRecords.length - run.perfectMatches,
            errors: 0,
            running: 0,
          }
    savedRuns.push(
      await getRepository(EvaluationExtractionRun).save(
        evaluationExtractionRunFactory
          .transient({
            organization,
            project,
            agent,
            agentSettings,
            evaluationExtractionDataset: dataset,
          })
          .build({
            keyMapping: SERIES_KEY_MAPPING,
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

/** A record of a run for a record of its dataset: the `answer` field holds the value given. */
export function saveRunRecord({
  getRepository,
  organization,
  project,
  run,
  datasetRecord,
  agentValue,
  status = "match",
}: Scope & {
  run: EvaluationExtractionRun
  datasetRecord: EvaluationExtractionDatasetRecord
  agentValue: string
  status?: EvaluationExtractionRunRecord["status"]
}) {
  const comparison: EvaluationExtractionRunRecordComparison = {
    answer: {
      agentValue,
      groundTruth: datasetRecord.data["col-answer"],
      status: status === "match" ? "match" : "mismatch",
    },
  }
  return getRepository(EvaluationExtractionRunRecord).save(
    evaluationExtractionRunRecordFactory
      .transient({
        organization,
        project,
        evaluationExtractionRun: run,
        evaluationExtractionDatasetRecord: datasetRecord,
      })
      .build({ status, comparison }),
  )
}
