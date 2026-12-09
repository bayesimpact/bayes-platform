import { z } from "zod"
import { projectParamsSchema } from "../common/params.dto"
import {
  conversationRunInputSchema,
  conversationRunOutputSchema,
  conversationRunRecordOutputSchema,
  conversationRunRecordStatusSchema,
  conversationRunStatusSchema,
  conversationRunSummarySchema,
} from "./conversation-runs.dto"
import {
  runSeriesFiguresSchema,
  runSeriesRecordLimitSchema,
  runSeriesRepetitionsSchema,
  runSeriesStatusSchema,
} from "./run-series.dto"

/** The params of the routes under one conversation run series. */
export const conversationRunSeriesParamsSchema = projectParamsSchema.extend({
  evaluationConversationRunSeriesId: z.uuid(),
})

export type ConversationRunSeriesParamsDto = z.output<typeof conversationRunSeriesParamsSchema>

/** A run of a series: its place in the series, where it stands and its figures. */
export const conversationRunSeriesRunSchema = z.object({
  id: z.uuid(),
  /** Its place in the series, from 1. */
  position: z.number().int(),
  status: conversationRunStatusSchema,
  /** None until the run started. */
  summary: conversationRunSummarySchema.nullable(),
})

export type ConversationRunSeriesRunDto = z.output<typeof conversationRunSeriesRunSchema>

/** The same conversation run started several times, to measure how stable the agent is. */
export const conversationRunSeriesOutputSchema = z.object({
  id: z.uuid(),
  evaluationConversationDatasetId: z.uuid(),
  /** The subset of the dataset every run asks alone: none when they ask the whole dataset. */
  subsetId: z.uuid().nullable(),
  agentId: z.uuid(),
  /** The version of the agent every run of the series asks. */
  agentSettings: conversationRunOutputSchema.shape.agentSettings,
  repetitions: z.number().int(),
  /** How many of the first records of the dataset, or of its subset, the runs ask: none for all. */
  recordLimit: z.number().int().nullable(),
  judgeModel: z.string(),
  judgeInstructions: z.string().nullable(),
  /** The saved instructions every run gave its judge: none when they were never saved. */
  judgeInstructionId: z.uuid().nullable(),
  description: z.string().nullable(),
  status: runSeriesStatusSchema,
  /** In position order. */
  runs: z.array(conversationRunSeriesRunSchema),
  createdAt: z.number(),
  updatedAt: z.number(),
})

export type ConversationRunSeriesOutputDto = z.output<typeof conversationRunSeriesOutputSchema>

/** What creates a series: what creates a run, how many runs, and how many records they ask. */
export const conversationRunSeriesInputSchema = conversationRunInputSchema.extend({
  repetitions: runSeriesRepetitionsSchema,
  recordLimit: runSeriesRecordLimitSchema,
})

export type ConversationRunSeriesInputDto = z.input<typeof conversationRunSeriesInputSchema>

/** The score one completed run gave a record: none when the run has no result for it. */
export const conversationRunSeriesScoreSchema = z.object({
  runId: z.uuid(),
  position: z.number().int(),
  status: conversationRunRecordStatusSchema.nullable(),
  score: z.number().nullable(),
})

/** One record of the dataset, compared across the completed runs of a series. */
export const conversationRunSeriesRowSchema = z.object({
  /** What finds the row again: the dataset record id, or a key of its own once it was deleted. */
  key: z.string(),
  evaluationConversationDatasetRecordId: z.uuid().nullable(),
  input: z.string(),
  expectedOutput: z.string(),
  /** One entry per completed run, in position order. */
  scores: z.array(conversationRunSeriesScoreSchema),
  median: z.number().nullable(),
  /** The best graded score minus the worst: none when no run graded the record. */
  spread: z.number().nullable(),
  errors: z.number().int(),
  /** None below 2 completed runs. */
  isStable: z.boolean().nullable(),
})

export type ConversationRunSeriesRowDto = z.output<typeof conversationRunSeriesRowSchema>

/**
 * The stability of a series: its figures over the average score of each completed run, and one
 * page of its rows, the least stable first.
 */
export const conversationRunSeriesStabilityOutputSchema = z.object({
  completedRuns: z.number().int(),
  totalRuns: z.number().int(),
  figures: runSeriesFiguresSchema,
  /** None below 2 completed runs: no record can be called stable then. */
  stableRecords: z.number().int().nullable(),
  totalRecords: z.number().int(),
  rows: z.array(conversationRunSeriesRowSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
})

export type ConversationRunSeriesStabilityOutputDto = z.output<
  typeof conversationRunSeriesStabilityOutputSchema
>

/** What each run of a series gave for one row of its stability, in position order. */
export const conversationRunSeriesRecordOutputSchema = z.object({
  key: z.string(),
  runs: z.array(
    z.object({
      runId: z.uuid(),
      position: z.number().int(),
      status: conversationRunStatusSchema,
      /** None when the run has no record for the row. */
      record: conversationRunRecordOutputSchema.nullable(),
    }),
  ),
})

export type ConversationRunSeriesRecordOutputDto = z.output<
  typeof conversationRunSeriesRecordOutputSchema
>
