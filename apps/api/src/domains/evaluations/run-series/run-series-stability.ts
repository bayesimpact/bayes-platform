import type { EvaluationConversationRunStatus } from "../conversation/runs/evaluation-conversation-run.entity"

export type RunSeriesStatus = "running" | "completed" | "failed" | "cancelled"

/** Mean of the two middle values on an even count, null on no value. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((first, second) => first - second)
  const middle = Math.floor(sorted.length / 2)
  const upper = sorted[middle] ?? 0
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] ?? 0) + upper) / 2
}

/** The status of a series from the statuses of its runs. */
export function runSeriesStatusOf(statuses: EvaluationConversationRunStatus[]): RunSeriesStatus {
  if (statuses.some((status) => status === "pending" || status === "running")) return "running"
  if (statuses.includes("failed")) return "failed"
  if (statuses.includes("cancelled")) return "cancelled"
  return "completed"
}

export type Figures = {
  average: number | null
  median: number | null
  min: number | null
  max: number | null
}

export function figuresOf(values: number[]): Figures {
  if (values.length === 0) return { average: null, median: null, min: null, max: null }
  return {
    average: values.reduce((sum, value) => sum + value, 0) / values.length,
    median: median(values),
    min: Math.min(...values),
    max: Math.max(...values),
  }
}
