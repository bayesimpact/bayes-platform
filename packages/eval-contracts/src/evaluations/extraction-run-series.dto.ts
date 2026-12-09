import { z } from "zod"
import { projectParamsSchema } from "../common/params.dto"
import { conversationRunOutputSchema } from "./conversation-runs.dto"
import {
  extractionRunInputSchema,
  extractionRunKeyMappingEntrySchema,
  extractionRunRecordOutputSchema,
  extractionRunRecordStatusSchema,
  extractionRunStatusSchema,
  extractionRunSummarySchema,
} from "./extraction-runs.dto"
import {
  runSeriesFiguresSchema,
  runSeriesRecordLimitSchema,
  runSeriesRepetitionsSchema,
  runSeriesStatusSchema,
} from "./run-series.dto"

/** The params of the routes under one extraction run series. */
export const extractionRunSeriesParamsSchema = projectParamsSchema.extend({
  evaluationExtractionRunSeriesId: z.uuid(),
})

export type ExtractionRunSeriesParamsDto = z.output<typeof extractionRunSeriesParamsSchema>

/** A run of a series: its place in the series, where it stands and its figures. */
export const extractionRunSeriesRunSchema = z.object({
  id: z.uuid(),
  /** Its place in the series, from 1. */
  position: z.number().int(),
  status: extractionRunStatusSchema,
  /** None until the run started. */
  summary: extractionRunSummarySchema.nullable(),
})

export type ExtractionRunSeriesRunDto = z.output<typeof extractionRunSeriesRunSchema>

/** The same extraction run started several times, to measure how stable the agent is. */
export const extractionRunSeriesOutputSchema = z.object({
  id: z.uuid(),
  evaluationExtractionDatasetId: z.uuid(),
  agentId: z.uuid(),
  /** The version of the agent every run of the series asks. */
  agentSettings: conversationRunOutputSchema.shape.agentSettings,
  keyMapping: z.array(extractionRunKeyMappingEntrySchema),
  repetitions: z.number().int(),
  /** How many of the first records of the dataset the runs ask: none for all of them. */
  recordLimit: z.number().int().nullable(),
  description: z.string().nullable(),
  status: runSeriesStatusSchema,
  /** In position order. */
  runs: z.array(extractionRunSeriesRunSchema),
  createdAt: z.number(),
  updatedAt: z.number(),
})

export type ExtractionRunSeriesOutputDto = z.output<typeof extractionRunSeriesOutputSchema>

/** What creates a series: what creates a run, how many runs, and how many records they ask. */
export const extractionRunSeriesInputSchema = extractionRunInputSchema.extend({
  repetitions: runSeriesRepetitionsSchema,
  recordLimit: runSeriesRecordLimitSchema,
})

export type ExtractionRunSeriesInputDto = z.input<typeof extractionRunSeriesInputSchema>

/** What one completed run gave a record: none when the run has no result for it. */
export const extractionRunSeriesResultSchema = z.object({
  runId: z.uuid(),
  position: z.number().int(),
  status: extractionRunRecordStatusSchema.nullable(),
})

/** One record of the dataset, compared across the completed runs of a series. */
export const extractionRunSeriesRowSchema = z.object({
  /** What finds the row again: the dataset record id. */
  key: z.string(),
  evaluationExtractionDatasetRecordId: z.uuid(),
  /** The row of the dataset, with a value per column id: what names the record on screen. */
  datasetRecordData: z.record(z.string(), z.unknown()),
  /** One entry per completed run, in position order. */
  results: z.array(extractionRunSeriesResultSchema),
  /** How many completed runs matched on every scored field. */
  perfectMatches: z.number().int(),
  /** The scored fields whose extracted value differs from one run to another. */
  varyingFields: z.array(z.string()),
  errors: z.number().int(),
  /** None below 2 completed runs. */
  isStable: z.boolean().nullable(),
})

export type ExtractionRunSeriesRowDto = z.output<typeof extractionRunSeriesRowSchema>

/**
 * The stability of a series: its figures over the perfect-match rate of each completed run, and
 * one page of its rows, the least stable first.
 */
export const extractionRunSeriesStabilityOutputSchema = z.object({
  completedRuns: z.number().int(),
  totalRuns: z.number().int(),
  figures: runSeriesFiguresSchema,
  /** None below 2 completed runs: no record can be called stable then. */
  stableRecords: z.number().int().nullable(),
  totalRecords: z.number().int(),
  rows: z.array(extractionRunSeriesRowSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
})

export type ExtractionRunSeriesStabilityOutputDto = z.output<
  typeof extractionRunSeriesStabilityOutputSchema
>

/** What each run of a series gave for one row of its stability, in position order. */
export const extractionRunSeriesRecordOutputSchema = z.object({
  key: z.string(),
  runs: z.array(
    z.object({
      runId: z.uuid(),
      position: z.number().int(),
      status: extractionRunStatusSchema,
      /** None when the run has no record for the row. */
      record: extractionRunRecordOutputSchema.nullable(),
    }),
  ),
})

export type ExtractionRunSeriesRecordOutputDto = z.output<
  typeof extractionRunSeriesRecordOutputSchema
>
