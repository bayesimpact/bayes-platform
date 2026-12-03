import { EVALUATION_EXTRACTION_RUN_STATUS_CHANGED_CHANNEL_DTO } from "@bayes-platform/api-contracts"
import { AppConfig } from "@/config/app-config"

// Read when the file loads, for the decorators: Nest is not up yet.
const appConfig = AppConfig.fromEnvironment()

export const EVALUATION_EXTRACTION_RUN_QUEUE_NAME = appConfig.getString(
  "EVALUATION_EXTRACTION_RUN_QUEUE_NAME",
  "evaluation-extraction-run-queue",
)

export const EVALUATION_EXTRACTION_RUN_EXECUTE_QUEUE_NAME = appConfig.getString(
  "EVALUATION_EXTRACTION_RUN_EXECUTE_QUEUE_NAME",
  "evaluation-extraction-run-execute-queue",
)

export const EVALUATION_EXTRACTION_RUN_JOB_NAME = "evaluation-extraction-run-job"
export const EVALUATION_EXTRACTION_RUN_RECORD_JOB_NAME = "evaluation-extraction-run-record-job"

export const EVALUATION_EXTRACTION_RUN_STATUS_CHANGED_CHANNEL =
  EVALUATION_EXTRACTION_RUN_STATUS_CHANGED_CHANNEL_DTO

export const DEFAULT_EVALUATION_EXTRACTION_RUN_CONCURRENCY = 10
// Number of extraction record jobs processed concurrently by a single worker.
export const EVALUATION_EXTRACTION_RUN_CONCURRENCY = appConfig.getPositiveInt(
  "EVALUATION_EXTRACTION_RUN_CONCURRENCY",
  DEFAULT_EVALUATION_EXTRACTION_RUN_CONCURRENCY,
)
