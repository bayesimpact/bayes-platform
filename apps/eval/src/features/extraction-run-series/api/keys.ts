import type { ExtractionRunSeriesParamsDto, ProjectParamsDto } from "@bayes-platform/eval-contracts"

const EXTRACTION_RUN_SERIES_QUERY_KEY = ["extraction-run-series"] as const

export const extractionRunSeriesKeys = {
  all: EXTRACTION_RUN_SERIES_QUERY_KEY,
  ofProject: (project: ProjectParamsDto) =>
    [...extractionRunSeriesKeys.all, "project", project.organizationId, project.projectId] as const,
  /** A series with its stability and its rows. */
  ofSeries: (series: ExtractionRunSeriesParamsDto) =>
    [...extractionRunSeriesKeys.all, "series", series.evaluationExtractionRunSeriesId] as const,
  detail: (series: ExtractionRunSeriesParamsDto) =>
    [...extractionRunSeriesKeys.ofSeries(series), "detail"] as const,
  /** Every page of the stability of a series. */
  stabilityPages: (series: ExtractionRunSeriesParamsDto) =>
    [...extractionRunSeriesKeys.ofSeries(series), "stability"] as const,
  /** A page of the stability of a series, counted from 0. */
  stability: (series: ExtractionRunSeriesParamsDto, page: number) =>
    [...extractionRunSeriesKeys.stabilityPages(series), page] as const,
  /** What each run gave for every row of the stability. */
  records: (series: ExtractionRunSeriesParamsDto) =>
    [...extractionRunSeriesKeys.ofSeries(series), "record"] as const,
  /** What each run gave for one row of the stability. */
  record: (series: ExtractionRunSeriesParamsDto, key: string) =>
    [...extractionRunSeriesKeys.records(series), key] as const,
}
