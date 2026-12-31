import { z } from "zod"
import { projectParamsSchema } from "../common/params.dto"
import { conversationRunSeriesInputSchema } from "./conversation-run-series.dto"
import { extractionRunSeriesInputSchema } from "./extraction-run-series.dto"
import { extractionRunKeyMappingEntrySchema } from "./extraction-runs.dto"
import { runSeriesRepetitionsSchema } from "./run-series.dto"

export const EVAL_SCHEDULED_RUNS_FEATURE_FLAG = "eval-scheduled-runs"

export const weeklyTimeSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  time: z.iso.time({ precision: -1 }),
  timeZone: z
    .string()
    .min(1)
    .max(100)
    .refine((zone) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: zone })
        return !/^[+-]/.test(zone)
      } catch {
        return false
      }
    }),
})
const weekly = {
  ...weeklyTimeSchema.shape,
  repetitions: z.union([z.literal(1), runSeriesRepetitionsSchema]),
  agentSettingsRevision: z.null(),
}

export const conversationScheduleInputSchema = conversationRunSeriesInputSchema.extend({
  ...weekly,
  kind: z.literal("conversation"),
})
export const extractionScheduleInputSchema = extractionRunSeriesInputSchema.extend({
  ...weekly,
  kind: z.literal("extraction"),
})
export type EvaluationScheduleInputDto =
  | z.input<typeof conversationScheduleInputSchema>
  | z.input<typeof extractionScheduleInputSchema>
export const scheduleStatusSchema = z.enum([
  "waiting",
  "dispatching",
  "launched",
  "unchanged",
  "empty",
  "incompatible",
  "disabled",
  "retrying",
  "failed",
])
export type ScheduleStatusDto = z.output<typeof scheduleStatusSchema>

export const scheduleOutputSchema = z.object({
  id: z.uuid(),
  agentId: z.uuid(),
  datasetId: z.uuid(),
  weekday: weekly.weekday,
  time: weekly.time,
  timeZone: z.string(),
  repetitions: weekly.repetitions,
  nextRunAt: z.number(),
  lastRunAt: z.number().nullable(),
  lastRevision: z.number().int().nullable(),
  status: scheduleStatusSchema,
  description: z.string().nullable(),
  subsetId: z.uuid().nullable(),
  recordLimit: z.number().int().nullable(),
  judgeModel: z.string().nullable(),
  judgeInstructions: z.string().nullable(),
  keyMapping: z.array(extractionRunKeyMappingEntrySchema),
})
export const scheduleParamsSchema = projectParamsSchema.extend({ scheduleId: z.uuid() })
export type ScheduleOutputDto = z.output<typeof scheduleOutputSchema>
