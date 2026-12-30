import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { PROJECT_PATH, projectParamsSchema } from "../common/params.dto"
import { successOutputSchema } from "../review-campaigns/review-campaigns.dto"
import {
  conversationScheduleInputSchema,
  extractionScheduleInputSchema,
  scheduleOutputSchema,
  scheduleParamsSchema,
} from "./schedules.dto"

const conversationPath = `${PROJECT_PATH}/evaluation-conversation-schedules`
export const EvalConversationSchedulesRoutes = {
  getAll: defineSchemaRoute({
    method: "get",
    path: conversationPath,
    params: projectParamsSchema,
    response: z.array(scheduleOutputSchema),
  }),
  createOne: defineSchemaRoute({
    method: "post",
    path: conversationPath,
    params: projectParamsSchema,
    body: conversationScheduleInputSchema,
    response: scheduleOutputSchema,
  }),
  deleteOne: defineSchemaRoute({
    method: "delete",
    path: `${conversationPath}/:scheduleId`,
    params: scheduleParamsSchema,
    response: successOutputSchema,
  }),
}
const extractionPath = `${PROJECT_PATH}/evaluation-extraction-schedules`
export const EvalExtractionSchedulesRoutes = {
  getAll: defineSchemaRoute({
    method: "get",
    path: extractionPath,
    params: projectParamsSchema,
    response: z.array(scheduleOutputSchema),
  }),
  createOne: defineSchemaRoute({
    method: "post",
    path: extractionPath,
    params: projectParamsSchema,
    body: extractionScheduleInputSchema,
    response: scheduleOutputSchema,
  }),
  deleteOne: defineSchemaRoute({
    method: "delete",
    path: `${extractionPath}/:scheduleId`,
    params: scheduleParamsSchema,
    response: successOutputSchema,
  }),
}
