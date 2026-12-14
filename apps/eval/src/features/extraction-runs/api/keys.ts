import type { ExtractionRunParamsDto } from "@bayes-platform/eval-contracts"
import type { RecordsSearch } from "@/lib/records-search"
import {
  EXTRACTION_RUNS_QUERY_KEY,
  extractionRunQueryKeyOf,
  extractionRunsOfProjectKey,
} from "@/lib/run-query-keys"

export const extractionRunKeys = {
  all: EXTRACTION_RUNS_QUERY_KEY,
  ofProject: extractionRunsOfProjectKey,
  /** A run and its records. */
  ofRun: (run: ExtractionRunParamsDto) => extractionRunQueryKeyOf(run.evaluationExtractionRunId),
  detail: (run: ExtractionRunParamsDto) => [...extractionRunKeys.ofRun(run), "detail"] as const,
  records: (run: ExtractionRunParamsDto) => [...extractionRunKeys.ofRun(run), "records"] as const,
  /** A page of the records of a run, for one order, one search and the filters added to it. */
  recordsPage: (
    run: ExtractionRunParamsDto,
    search: RecordsSearch,
    filters: Record<string, string>,
  ) => [...extractionRunKeys.records(run), search, filters] as const,
}
