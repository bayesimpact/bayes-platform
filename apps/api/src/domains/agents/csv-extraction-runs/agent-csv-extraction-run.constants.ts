import { AGENT_CSV_EXTRACTION_RUN_STATUS_CHANGED_CHANNEL_DTO } from "@bayes-platform/api-contracts"
import { AppConfig } from "@/config/app-config"

// Read when the file loads, for the decorators: Nest is not up yet.
const appConfig = AppConfig.fromEnvironment()

export const AGENT_CSV_EXTRACTION_RUN_QUEUE_NAME = appConfig.getString(
  "AGENT_CSV_EXTRACTION_RUN_QUEUE_NAME",
  "agent-csv-extraction-run-queue",
)

export const AGENT_CSV_EXTRACTION_RUN_EXECUTE_QUEUE_NAME = appConfig.getString(
  "AGENT_CSV_EXTRACTION_RUN_EXECUTE_QUEUE_NAME",
  "agent-csv-extraction-run-execute-queue",
)

export const AGENT_CSV_EXTRACTION_RUN_JOB_NAME = "agent-csv-extraction-run-job"
export const AGENT_CSV_EXTRACTION_RUN_RECORD_JOB_NAME = "agent-csv-extraction-run-record-job"

export const AGENT_CSV_EXTRACTION_RUN_STATUS_CHANGED_CHANNEL =
  AGENT_CSV_EXTRACTION_RUN_STATUS_CHANGED_CHANNEL_DTO

export const DEFAULT_AGENT_CSV_EXTRACTION_RUN_CONCURRENCY = 10
// Number of extraction record jobs processed concurrently by a single worker.
export const AGENT_CSV_EXTRACTION_RUN_CONCURRENCY = appConfig.getPositiveInt(
  "AGENT_CSV_EXTRACTION_RUN_CONCURRENCY",
  DEFAULT_AGENT_CSV_EXTRACTION_RUN_CONCURRENCY,
)
