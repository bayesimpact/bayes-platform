import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { PROJECT_PATH, projectParamsSchema } from "../common/params.dto"
import { successOutputSchema } from "../review-campaigns/review-campaigns.dto"
import {
  conversationRunSeriesInputSchema,
  conversationRunSeriesOutputSchema,
  conversationRunSeriesParamsSchema,
  conversationRunSeriesRecordOutputSchema,
  conversationRunSeriesStabilityOutputSchema,
} from "./conversation-run-series.dto"
import { conversationRunUpdateInputSchema } from "./conversation-runs.dto"
import { runSeriesRecordQuerySchema, runSeriesRowsQuerySchema } from "./run-series.dto"

const SERIES_LIST_PATH = `${PROJECT_PATH}/evaluation-conversation-run-series`
const SERIES_PATH = `${SERIES_LIST_PATH}/:evaluationConversationRunSeriesId`

/** The conversation run series of a project, for who evaluates its agents. */
export const EvalConversationRunSeriesRoutes = {
  getAll: defineSchemaRoute({
    method: "get",
    path: SERIES_LIST_PATH,
    params: projectParamsSchema,
    response: z.array(conversationRunSeriesOutputSchema),
  }),
  getOne: defineSchemaRoute({
    method: "get",
    path: SERIES_PATH,
    params: conversationRunSeriesParamsSchema,
    response: conversationRunSeriesOutputSchema,
  }),
  /** Creates a series and its runs, and starts them. The project needs `eval-repeated-runs`. */
  createOne: defineSchemaRoute({
    method: "post",
    path: SERIES_LIST_PATH,
    params: projectParamsSchema,
    body: conversationRunSeriesInputSchema,
    response: conversationRunSeriesOutputSchema,
  }),
  /** The figures of a series over its completed runs, and one page of its rows. */
  getStability: defineSchemaRoute({
    method: "get",
    path: `${SERIES_PATH}/stability`,
    params: conversationRunSeriesParamsSchema,
    query: runSeriesRowsQuerySchema,
    response: conversationRunSeriesStabilityOutputSchema,
  }),
  /** What each run of a series gave for one row of its stability. */
  getRecord: defineSchemaRoute({
    method: "get",
    path: `${SERIES_PATH}/record`,
    params: conversationRunSeriesParamsSchema,
    query: runSeriesRecordQuerySchema,
    response: conversationRunSeriesRecordOutputSchema,
  }),
  /** Cancels the runs of a series that have not ended. */
  cancelOne: defineSchemaRoute({
    method: "post",
    path: `${SERIES_PATH}/cancel`,
    params: conversationRunSeriesParamsSchema,
    response: conversationRunSeriesOutputSchema,
  }),
  /** Deletes a series with its runs. */
  deleteOne: defineSchemaRoute({
    method: "delete",
    path: SERIES_PATH,
    params: conversationRunSeriesParamsSchema,
    response: successOutputSchema,
  }),
  /** Changes the description of a series, whatever its status. */
  updateOne: defineSchemaRoute({
    method: "patch",
    path: SERIES_PATH,
    params: conversationRunSeriesParamsSchema,
    body: conversationRunUpdateInputSchema,
    response: conversationRunSeriesOutputSchema,
  }),
}
