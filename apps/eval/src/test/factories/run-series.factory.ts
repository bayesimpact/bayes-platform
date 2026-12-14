import {
  type ConversationRunRecordOutputDto,
  type ConversationRunSeriesOutputDto,
  type ConversationRunSeriesRecordOutputDto,
  type ConversationRunSeriesRowDto,
  type ConversationRunSeriesStabilityOutputDto,
  conversationRunSeriesOutputSchema,
  conversationRunSeriesRecordOutputSchema,
  conversationRunSeriesStabilityOutputSchema,
  type ExtractionRunRecordOutputDto,
  type ExtractionRunSeriesOutputDto,
  type ExtractionRunSeriesRecordOutputDto,
  type ExtractionRunSeriesRowDto,
  type ExtractionRunSeriesStabilityOutputDto,
  extractionRunSeriesOutputSchema,
  extractionRunSeriesRecordOutputSchema,
  extractionRunSeriesStabilityOutputSchema,
  type RunSeriesFiguresDto,
} from "@bayes-platform/eval-contracts"
import type { ConversationDatasetRecord } from "./conversation-datasets.factory"
import {
  buildConversationRun,
  buildConversationRunRecord,
  type ConversationRunRecord,
} from "./conversation-runs.factory"
import { columnIdOf, type ExtractionDatasetEntry } from "./extraction-datasets.factory"
import {
  buildExtractionRun,
  buildExtractionRunRecord,
  type ExtractionRunEntry,
} from "./extraction-runs.factory"
import { daysAgo } from "./review-campaigns.factory"

/**
 * A conversation run series of a project: the handlers answer its stability from its runs and
 * its rows, and what each run gave for a row from its records.
 */
export type ConversationRunSeriesEntry = {
  projectId: string
  series: ConversationRunSeriesOutputDto
  /** The rows of its stability, the least stable first: none by default. */
  rows?: ConversationRunSeriesRowDto[]
  /** Its figures over its completed runs: none by default. */
  figures?: RunSeriesFiguresDto
  /** What its runs gave for each row, by the row's key. */
  records?: ConversationRunSeriesRecordOutputDto[]
}

/** An extraction run series of a project, as the conversation one. */
export type ExtractionRunSeriesEntry = {
  projectId: string
  series: ExtractionRunSeriesOutputDto
  rows?: ExtractionRunSeriesRowDto[]
  figures?: RunSeriesFiguresDto
  records?: ExtractionRunSeriesRecordOutputDto[]
}

const AGENT_SETTINGS = { revision: 2 }

/** The runs of a series, all of one status, in position order. */
function seriesRunsOf<TStatus extends string>(repetitions: number, status: TStatus) {
  return Array.from({ length: repetitions }, (_unused, index) => ({
    id: crypto.randomUUID(),
    position: index + 1,
    status,
    summary: null,
  }))
}

/** A conversation run series, checked against the contract: its runs are completed by default. */
export function buildConversationRunSeries(
  overrides: Partial<ConversationRunSeriesOutputDto> = {},
): ConversationRunSeriesOutputDto {
  const repetitions = overrides.repetitions ?? 3
  return conversationRunSeriesOutputSchema.parse({
    id: crypto.randomUUID(),
    evaluationConversationDatasetId: crypto.randomUUID(),
    subsetId: null,
    agentId: crypto.randomUUID(),
    agentSettings: AGENT_SETTINGS,
    repetitions,
    judgeModel: "model-large",
    description: null,
    status: "completed",
    runs: seriesRunsOf(repetitions, "completed"),
    createdAt: daysAgo(1),
    ...overrides,
  })
}

/** The stability of a series that no run has measured yet. */
export function buildConversationRunSeriesStability(
  overrides: Partial<ConversationRunSeriesStabilityOutputDto> = {},
): ConversationRunSeriesStabilityOutputDto {
  return conversationRunSeriesStabilityOutputSchema.parse({
    completedRuns: 0,
    totalRuns: 0,
    figures: { average: null, median: null, min: null, max: null },
    stableRecords: null,
    totalRecords: 0,
    rows: [],
    total: 0,
    page: 0,
    limit: 50,
    ...overrides,
  })
}

/** What the runs of a series gave for one row: none of them has a record for it. */
export function buildConversationRunSeriesRecord(
  key: string,
  overrides: Partial<ConversationRunSeriesRecordOutputDto> = {},
): ConversationRunSeriesRecordOutputDto {
  return conversationRunSeriesRecordOutputSchema.parse({ key, runs: [], ...overrides })
}

/** An extraction run series, checked against the contract: its runs are completed by default. */
export function buildExtractionRunSeries(
  overrides: Partial<ExtractionRunSeriesOutputDto> = {},
): ExtractionRunSeriesOutputDto {
  const repetitions = overrides.repetitions ?? 3
  return extractionRunSeriesOutputSchema.parse({
    id: crypto.randomUUID(),
    evaluationExtractionDatasetId: crypto.randomUUID(),
    agentId: crypto.randomUUID(),
    agentSettings: AGENT_SETTINGS,
    keyMapping: [{ agentOutputKey: "title", datasetColumnId: crypto.randomUUID(), mode: "scored" }],
    repetitions,
    description: null,
    status: "completed",
    runs: seriesRunsOf(repetitions, "completed"),
    createdAt: daysAgo(1),
    ...overrides,
  })
}

/** The stability of a series that no run has measured yet. */
export function buildExtractionRunSeriesStability(
  overrides: Partial<ExtractionRunSeriesStabilityOutputDto> = {},
): ExtractionRunSeriesStabilityOutputDto {
  return extractionRunSeriesStabilityOutputSchema.parse({
    completedRuns: 0,
    totalRuns: 0,
    figures: { average: null, median: null, min: null, max: null },
    stableRecords: null,
    totalRecords: 0,
    rows: [],
    total: 0,
    page: 0,
    limit: 50,
    ...overrides,
  })
}

/** What the runs of a series gave for one row: none of them has a record for it. */
export function buildExtractionRunSeriesRecord(
  key: string,
  overrides: Partial<ExtractionRunSeriesRecordOutputDto> = {},
): ExtractionRunSeriesRecordOutputDto {
  return extractionRunSeriesRecordOutputSchema.parse({ key, runs: [], ...overrides })
}

/** The middle value of a list of numbers: none for an empty list. */
function medianOf(values: number[]): number | null {
  const sorted = [...values].sort((first, second) => first - second)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length === 0) return null
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? null)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
}

/** The figures of a series over one value per completed run, as the API counts them. */
function figuresOf(values: number[]): RunSeriesFiguresDto {
  if (values.length === 0) return { average: null, median: null, min: null, max: null }
  return {
    average: values.reduce((sum, value) => sum + value, 0) / values.length,
    median: medianOf(values),
    min: Math.min(...values),
    max: Math.max(...values),
  }
}

/** The runs of a series: the first ones completed, the others still running. */
function runsOfSeries(repetitions: number, completedRuns: number) {
  return seriesRunsOf(repetitions, "completed").map((run) =>
    run.position <= completedRuns ? run : { ...run, status: "running" as const },
  )
}

/** The scores three runs give each record of a series: the second record's answers vary. */
const CONVERSATION_SERIES_SCORES = [
  [5, 5, 5],
  [5, 2, 4],
]

/** What a run answered when its answer fell short, by its score. */
const WEAKER_ANSWERS: Record<number, string> = {
  2: "You can change it, but only once a year.",
  4: "Yes, you can switch plan from the billing page.",
}

/**
 * A series of three runs over the first two records of a conversation dataset: the first
 * `completedRuns` are over, and the others run. The second record's scores vary from one run to
 * another, so its row comes first; the first record's do not.
 */
export function buildConversationRunSeriesEntry(
  projectId: string,
  agentId: string,
  dataset: ConversationDatasetRecord,
  { completedRuns = 3 }: { completedRuns?: number } = {},
): { entry: ConversationRunSeriesEntry; runs: ConversationRunRecord[] } {
  const series = buildConversationRunSeries({
    evaluationConversationDatasetId: dataset.dataset.id,
    agentId,
    status: completedRuns === 3 ? "completed" : "running",
    runs: runsOfSeries(3, completedRuns),
  })
  const completed = series.runs.filter((run) => run.status === "completed")
  const sources = dataset.records.slice(0, CONVERSATION_SERIES_SCORES.length)
  const rows = sources.map((source, index): ConversationRunSeriesRowDto => {
    const scores = completed.map((run) => ({
      runId: run.id,
      position: run.position,
      status: "graded" as const,
      score: CONVERSATION_SERIES_SCORES[index]?.[run.position - 1] ?? null,
    }))
    const graded = scores.flatMap((entry) => entry.score ?? [])
    const spread = graded.length > 0 ? Math.max(...graded) - Math.min(...graded) : null
    return {
      key: source.id,
      input: source.input,
      scores,
      median: medianOf(graded),
      spread,
      isStable: completed.length < 2 ? null : spread === 0,
    }
  })
  const records = rows.map((row, index) => ({
    key: row.key,
    runs: series.runs.map((run) => {
      const source = sources[index]
      const expectedOutput = source?.expectedOutput ?? ""
      const score = row.scores.find((entry) => entry.runId === run.id)?.score ?? null
      const record: ConversationRunRecordOutputDto = buildConversationRunRecord({
        evaluationConversationDatasetRecordId: row.key,
        input: row.input,
        expectedOutput,
        status: run.status === "completed" ? "graded" : "running",
        output:
          run.status !== "completed"
            ? null
            : score === null || score === 5
              ? `Answer of run ${run.position}: ${expectedOutput}`
              : `Answer of run ${run.position}: ${WEAKER_ANSWERS[score] ?? expectedOutput}`,
        score,
      })
      return { runId: run.id, position: run.position, status: run.status, record }
    }),
  }))
  // The least stable first, as the API sorts them.
  rows.sort((first, second) => (second.spread ?? 0) - (first.spread ?? 0))
  const runAverages = completed.map((run) => {
    const scores = rows.flatMap(
      (row) => row.scores.find((entry) => entry.runId === run.id)?.score ?? [],
    )
    return scores.reduce((sum, score) => sum + score, 0) / scores.length
  })
  // A completed run gives its summary, as the series' runs carry it.
  series.runs = series.runs.map((run) => {
    const averageScore = runAverages[completed.findIndex((entry) => entry.id === run.id)]
    if (averageScore === undefined) return run
    const total = rows.length
    return { ...run, summary: { total, graded: total, errors: 0, running: 0, averageScore } }
  })
  // Each run of the series is a run of the project too, whose page opens from the series'.
  const runs = series.runs.map((run) =>
    buildConversationRun(
      projectId,
      {
        id: run.id,
        agentId,
        evaluationConversationDatasetId: dataset.dataset.id,
        status: run.status,
        seriesId: series.id,
        seriesPosition: run.position,
      },
      records.flatMap(
        (entry) => entry.runs.find((candidate) => candidate.runId === run.id)?.record ?? [],
      ),
    ),
  )
  return { entry: { projectId, series, rows, figures: figuresOf(runAverages), records }, runs }
}

/** What three runs return for the category of each record: the second one's varies. */
const EXTRACTION_SERIES_CATEGORIES = [
  ["Pricing", "Pricing", "Pricing"],
  ["Product", "Support", "Support"],
  ["Support", "Support", null],
]

/**
 * A series of three runs over the first three records of an extraction dataset: the first
 * `completedRuns` are over, all three by default, and the others run. The first record matches in
 * every run, the second one's category varies, and the third one fails in the last run. Both of
 * those come first.
 */
export function buildExtractionRunSeriesEntry(
  projectId: string,
  agentId: string,
  dataset: ExtractionDatasetEntry,
  { completedRuns = 3 }: { completedRuns?: number } = {},
): { entry: ExtractionRunSeriesEntry; runs: ExtractionRunEntry[] } {
  const series = buildExtractionRunSeries({
    evaluationExtractionDatasetId: dataset.dataset.id,
    agentId,
    keyMapping: [
      { agentOutputKey: "title", datasetColumnId: columnIdOf(1), mode: "scored" },
      { agentOutputKey: "category", datasetColumnId: columnIdOf(2), mode: "scored" },
    ],
    status: completedRuns === 3 ? "completed" : "running",
    runs: runsOfSeries(3, completedRuns),
  })
  const sources = dataset.records.slice(0, EXTRACTION_SERIES_CATEGORIES.length)
  const recordsOfRow = sources.map((source, index) =>
    series.runs.map((run): ExtractionRunRecordOutputDto => {
      if (run.status !== "completed") {
        return buildExtractionRunRecord({
          evaluationExtractionDatasetRecordId: source.id,
          status: "running",
          comparison: null,
          datasetRecordData: source.data,
        })
      }
      const title = String(source.data[columnIdOf(1)] ?? "")
      const truth = String(source.data[columnIdOf(2)] ?? "")
      const category = EXTRACTION_SERIES_CATEGORIES[index]?.[run.position - 1] ?? null
      if (category === null) {
        return buildExtractionRunRecord({
          evaluationExtractionDatasetRecordId: source.id,
          status: "error",
          comparison: null,
          errorDetails: "The model did not answer in time.",
          datasetRecordData: source.data,
        })
      }
      const isMatch = category === truth
      return buildExtractionRunRecord({
        evaluationExtractionDatasetRecordId: source.id,
        status: isMatch ? "match" : "mismatch",
        comparison: {
          title: { agentValue: title, groundTruth: title, status: "match" },
          category: {
            agentValue: category,
            groundTruth: truth,
            status: isMatch ? "match" : "mismatch",
          },
        },
        datasetRecordData: source.data,
      })
    }),
  )
  const rows = sources.map((source, index): ExtractionRunSeriesRowDto => {
    const runRecords = recordsOfRow[index] ?? []
    // One result per completed run, as the API counts them.
    const results = series.runs.flatMap((run, runIndex) =>
      run.status === "completed"
        ? [{ runId: run.id, position: run.position, status: runRecords[runIndex]?.status ?? null }]
        : [],
    )
    const categories = new Set(
      runRecords.flatMap((record) => record.comparison?.category?.agentValue ?? []),
    )
    const errors = results.filter((result) => result.status === "error").length
    const varyingFields = categories.size > 1 ? ["category"] : []
    return {
      key: source.id,
      datasetRecordData: source.data,
      results,
      perfectMatches: results.filter((result) => result.status === "match").length,
      varyingFields,
      isStable: results.length < 2 ? null : errors === 0 && varyingFields.length === 0,
    }
  })
  const records = rows.map((row, index) => ({
    key: row.key,
    runs: series.runs.map((run, runIndex) => ({
      runId: run.id,
      position: run.position,
      status: run.status,
      record: recordsOfRow[index]?.[runIndex] ?? null,
    })),
  }))
  // The records with an error first, then those that vary, as the API sorts them.
  const errorsOf = (row: ExtractionRunSeriesRowDto) =>
    row.results.filter((result) => result.status === "error").length
  rows.sort(
    (first, second) =>
      errorsOf(second) - errorsOf(first) ||
      second.varyingFields.length - first.varyingFields.length,
  )
  // Each completed run gives its summary, as the series' runs carry it.
  series.runs = series.runs.map((run) => {
    if (run.status !== "completed") return run
    const statuses = rows.flatMap(
      (row) => row.results.find((result) => result.runId === run.id)?.status ?? [],
    )
    const countOf = (status: string) => statuses.filter((entry) => entry === status).length
    return {
      ...run,
      summary: {
        total: rows.length,
        perfectMatches: countOf("match"),
        mismatches: countOf("mismatch"),
        errors: countOf("error"),
        running: 0,
      },
    }
  })
  const matchRates = series.runs.flatMap((run) =>
    run.summary ? [run.summary.perfectMatches / rows.length] : [],
  )
  // Each run of the series is a run of the project too, whose page opens from the series'.
  const runs = series.runs.map((run, runIndex) =>
    buildExtractionRun(
      projectId,
      {
        id: run.id,
        agentId,
        evaluationExtractionDatasetId: dataset.dataset.id,
        keyMapping: series.keyMapping,
        status: run.status,
        seriesId: series.id,
        seriesPosition: run.position,
      },
      recordsOfRow.flatMap((runRecords) => runRecords[runIndex] ?? []),
    ),
  )
  return { entry: { projectId, series, rows, figures: figuresOf(matchRates), records }, runs }
}
