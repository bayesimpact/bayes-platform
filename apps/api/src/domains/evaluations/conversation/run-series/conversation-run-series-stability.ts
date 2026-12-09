import { createHash } from "node:crypto"
import { median } from "../../run-series/run-series-stability"

export type ConversationRunRecordLike = {
  evaluationConversationDatasetRecordId: string | null
  input: string
  expectedOutput: string
  status: "graded" | "error" | "running" | "cancelled"
  score: number | null
}

export type ConversationStabilityScore = {
  runId: string
  position: number
  status: ConversationRunRecordLike["status"] | null
  score: number | null
}

export type ConversationStabilityRow = {
  key: string
  evaluationConversationDatasetRecordId: string | null
  input: string
  expectedOutput: string
  scores: ConversationStabilityScore[]
  median: number | null
  spread: number | null
  errors: number
  isStable: boolean | null
}

export type ConversationStability = {
  stableRecords: number | null
  totalRecords: number
  rows: ConversationStabilityRow[]
}

type StabilityRun = { runId: string; position: number; records: ConversationRunRecordLike[] }

export function conversationStabilityOf(input: {
  datasetRecordIds: string[]
  runs: StabilityRun[]
}): ConversationStability {
  const { datasetRecordIds, runs } = input
  const hasSeveralRuns = runs.length >= 2

  const recordsByKey = new Map<
    string,
    { first: ConversationRunRecordLike; byRunId: Map<string, ConversationRunRecordLike> }
  >()
  for (const run of runs) {
    const keys = conversationRecordKeysOf(run.records)
    run.records.forEach((record, index) => {
      const key = keys[index] ?? ""
      const entry = recordsByKey.get(key) ?? { first: record, byRunId: new Map() }
      entry.byRunId.set(run.runId, record)
      recordsByKey.set(key, entry)
    })
  }

  const rows = [...recordsByKey.entries()].map(([key, { first, byRunId }]) =>
    rowOf(key, first, byRunId, runs, hasSeveralRuns),
  )

  const datasetIndexOf = new Map(datasetRecordIds.map((id, index) => [id, index]))
  const orderOf = new Map(rows.map((row, index) => [row.key, index]))
  const positionOf = (row: ConversationStabilityRow): number =>
    datasetIndexOf.get(row.key) ?? datasetRecordIds.length + (orderOf.get(row.key) ?? 0)

  rows.sort(
    (first, second) =>
      second.errors - first.errors ||
      (second.spread ?? -1) - (first.spread ?? -1) ||
      positionOf(first) - positionOf(second),
  )

  return {
    stableRecords: hasSeveralRuns ? rows.filter((row) => row.isStable).length : null,
    totalRecords: rows.length,
    rows,
  }
}

function rowOf(
  key: string,
  first: ConversationRunRecordLike,
  byRunId: Map<string, ConversationRunRecordLike>,
  runs: StabilityRun[],
  hasSeveralRuns: boolean,
): ConversationStabilityRow {
  const scores = runs.map((run) => {
    const record = byRunId.get(run.runId)
    return {
      runId: run.runId,
      position: run.position,
      status: record?.status ?? null,
      score: record?.score ?? null,
    }
  })
  const gradedScores = scores.flatMap((entry) =>
    entry.status === "graded" && entry.score !== null ? [entry.score] : [],
  )
  const errors = scores.filter((entry) => entry.status === "error").length
  const spread =
    gradedScores.length > 0 ? Math.max(...gradedScores) - Math.min(...gradedScores) : null
  return {
    key,
    evaluationConversationDatasetRecordId: first.evaluationConversationDatasetRecordId,
    input: first.input,
    expectedOutput: first.expectedOutput,
    scores,
    median: median(gradedScores),
    spread,
    errors,
    isStable: hasSeveralRuns ? gradedScores.length === runs.length && spread === 0 : null,
  }
}

/**
 * The key of each record of one run, in the order of the records: its dataset record id, or, when
 * that record was deleted, what it asked and which time in the run.
 */
export function conversationRecordKeysOf(
  records: Pick<
    ConversationRunRecordLike,
    "evaluationConversationDatasetRecordId" | "input" | "expectedOutput"
  >[],
): string[] {
  const deletedAsked = new Map<string, number>()
  return records.map(
    (record) => record.evaluationConversationDatasetRecordId ?? deletedKeyOf(record, deletedAsked),
  )
}

/**
 * The key of a record whose dataset record was deleted: which time in its run it asked the same,
 * and a hash of what it asked, so that the key stays short enough for a URL.
 */
function deletedKeyOf(
  record: Pick<ConversationRunRecordLike, "input" | "expectedOutput">,
  deletedAsked: Map<string, number>,
): string {
  const askedHash = createHash("sha256")
    .update(JSON.stringify([record.input, record.expectedOutput]))
    .digest("hex")
  const occurrence = deletedAsked.get(askedHash) ?? 0
  deletedAsked.set(askedHash, occurrence + 1)
  return `deleted:${occurrence}:${askedHash}`
}
