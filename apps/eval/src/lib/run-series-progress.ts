import type { RunSeriesStatusDto } from "@bayes-platform/eval-contracts"
import type { RunStatus } from "./run-status"

/** What a series' read says of how far it went, whatever the type of its agent. */
type SeriesProgress = { status: RunSeriesStatusDto; runs: { status: RunStatus }[] }

const completedRunsOf = (series: SeriesProgress) =>
  series.runs.filter((run) => run.status === "completed").length

/**
 * Whether the stability of a series changed between two reads of it: a run completed since, or
 * the series ended. Its stability compares the completed runs alone, so nothing else changes it.
 */
export const hasSeriesProgressed = (before: SeriesProgress | undefined, read: SeriesProgress) =>
  before !== undefined &&
  (completedRunsOf(before) !== completedRunsOf(read) ||
    (before.status === "running" && read.status !== "running"))
