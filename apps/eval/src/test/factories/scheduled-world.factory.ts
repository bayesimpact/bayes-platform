import { addSchedule } from "../msw/schedule-handlers"
import { required } from "../required"
import {
  buildConversationRunSeriesWorld,
  buildExtractionRunSeriesWorld,
  withSchedules,
} from "./eval-world.factory"

const weekly = {
  weekday: 2,
  time: "20:00",
  timeZone: "Europe/Paris",
  agentSettingsRevision: null,
  repetitions: 3,
  recordLimit: null,
}

export function buildScheduledConversationWorld() {
  const world = withSchedules(buildConversationRunSeriesWorld())
  const { series, projectId } = required(world.conversationRunSeries[0], "conversation series")
  const entry = addSchedule(world, projectId, {
    ...weekly,
    kind: "conversation",
    agentId: series.agentId,
    datasetId: series.evaluationConversationDatasetId,
    judgeModel: series.judgeModel,
    judgeInstructions: "Check the entire answer",
    judgeInstructionId: null,
    description: "Weekly accuracy",
  })
  entry.lastRunAt = series.createdAt
  entry.lastRevision = series.agentSettings.revision
  entry.status = "unchanged"
  return world
}

export function buildScheduledExtractionWorld() {
  const world = withSchedules(buildExtractionRunSeriesWorld())
  const { series, projectId } = required(world.extractionRunSeries[0], "extraction series")
  const entry = addSchedule(world, projectId, {
    ...weekly,
    kind: "extraction",
    agentId: series.agentId,
    evaluationExtractionDatasetId: series.evaluationExtractionDatasetId,
    keyMapping: series.keyMapping,
  })
  entry.status = "incompatible"
  return world
}
