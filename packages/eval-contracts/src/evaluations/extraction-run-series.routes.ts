import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { PROJECT_PATH, projectParamsSchema } from "../common/params.dto"
import { successOutputSchema } from "../review-campaigns/review-campaigns.dto"
import { conversationRunUpdateInputSchema } from "./conversation-runs.dto"
import {
  extractionRunSeriesInputSchema,
  extractionRunSeriesOutputSchema,
  extractionRunSeriesParamsSchema,
  extractionRunSeriesRecordOutputSchema,
  extractionRunSeriesStabilityOutputSchema,
} from "./extraction-run-series.dto"
import { runSeriesRecordQuerySchema, runSeriesRowsQuerySchema } from "./run-series.dto"

const SERIES_LIST_PATH = `${PROJECT_PATH}/evaluation-extraction-run-series`
const SERIES_PATH = `${SERIES_LIST_PATH}/:evaluationExtractionRunSeriesId`

/** The extraction run series of a project, for who evaluates its agents. */
export const EvalExtractionRunSeriesRoutes = {
  getAll: defineSchemaRoute({
    method: "get",
    path: SERIES_LIST_PATH,
    params: projectParamsSchema,
    response: z.array(extractionRunSeriesOutputSchema),
  }),
  getOne: defineSchemaRoute({
    method: "get",
    path: SERIES_PATH,
    params: extractionRunSeriesParamsSchema,
    response: extractionRunSeriesOutputSchema,
  }),
  /** Creates a series and its runs, and starts them. The project needs `eval-repeated-runs`. */
  createOne: defineSchemaRoute({
    method: "post",
    path: SERIES_LIST_PATH,
    params: projectParamsSchema,
    body: extractionRunSeriesInputSchema,
    response: extractionRunSeriesOutputSchema,
  }),
  /** The figures of a series over its completed runs, and one page of its rows. */
  getStability: defineSchemaRoute({
    method: "get",
    path: `${SERIES_PATH}/stability`,
    params: extractionRunSeriesParamsSchema,
    query: runSeriesRowsQuerySchema,
    response: extractionRunSeriesStabilityOutputSchema,
  }),
  /** What each run of a series gave for one row of its stability. */
  getRecord: defineSchemaRoute({
    method: "get",
    path: `${SERIES_PATH}/record`,
    params: extractionRunSeriesParamsSchema,
    query: runSeriesRecordQuerySchema,
    response: extractionRunSeriesRecordOutputSchema,
  }),
  /** Cancels the runs of a series that have not ended. */
  cancelOne: defineSchemaRoute({
    method: "post",
    path: `${SERIES_PATH}/cancel`,
    params: extractionRunSeriesParamsSchema,
    response: extractionRunSeriesOutputSchema,
  }),
  /** Deletes a series with its runs. */
  deleteOne: defineSchemaRoute({
    method: "delete",
    path: SERIES_PATH,
    params: extractionRunSeriesParamsSchema,
    response: successOutputSchema,
  }),
  /** Changes the description of a series, whatever its status. */
  updateOne: defineSchemaRoute({
    method: "patch",
    path: SERIES_PATH,
    params: extractionRunSeriesParamsSchema,
    body: conversationRunUpdateInputSchema,
    response: extractionRunSeriesOutputSchema,
  }),
}
