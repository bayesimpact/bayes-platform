import {
  type ConversationRunSeriesOutputDto,
  type ConversationRunSeriesRecordOutputDto,
  type ConversationRunSeriesStabilityOutputDto,
  conversationRunSeriesOutputSchema,
  conversationRunSeriesRecordOutputSchema,
  conversationRunSeriesStabilityOutputSchema,
  type ExtractionRunSeriesOutputDto,
  type ExtractionRunSeriesRecordOutputDto,
  type ExtractionRunSeriesStabilityOutputDto,
  extractionRunSeriesOutputSchema,
  extractionRunSeriesRecordOutputSchema,
  extractionRunSeriesStabilityOutputSchema,
} from "@bayes-platform/eval-contracts"
import { daysAgo } from "./review-campaigns.factory"

/** A conversation run series of a project: the handlers answer its stability from its runs. */
export type ConversationRunSeriesEntry = {
  projectId: string
  series: ConversationRunSeriesOutputDto
}

/** An extraction run series of a project. */
export type ExtractionRunSeriesEntry = {
  projectId: string
  series: ExtractionRunSeriesOutputDto
}

const AGENT_SETTINGS = {
  instructions: "You answer questions about plans and billing, in a few sentences.",
  model: "model-large",
  revision: 2,
  providerOptions: { google: { thinkingConfig: { thinkingLevel: "low" } } },
  documentsRagMode: "all",
}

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
    agentId: crypto.randomUUID(),
    agentSettings: AGENT_SETTINGS,
    repetitions,
    recordLimit: null,
    judgeModel: "model-large",
    judgeInstructions: null,
    judgeInstructionId: null,
    description: null,
    status: "completed",
    runs: seriesRunsOf(repetitions, "completed"),
    createdAt: daysAgo(1),
    updatedAt: daysAgo(1) + 125_000,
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
    recordLimit: null,
    description: null,
    status: "completed",
    runs: seriesRunsOf(repetitions, "completed"),
    createdAt: daysAgo(1),
    updatedAt: daysAgo(1) + 125_000,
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
