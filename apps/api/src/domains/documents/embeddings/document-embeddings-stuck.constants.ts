import { AppConfig } from "@/config/app-config"

// Read when the file loads, for the decorators: Nest is not up yet.
const appConfig = AppConfig.fromEnvironment()

const DEFAULT_DOCUMENT_EMBEDDINGS_STUCK_SWEEP_QUEUE_NAME = "document-embeddings-stuck-sweep"

export const DOCUMENT_EMBEDDINGS_STUCK_SWEEP_QUEUE_NAME = appConfig.getString(
  "DOCUMENT_EMBEDDINGS_STUCK_SWEEP_QUEUE_NAME",
  DEFAULT_DOCUMENT_EMBEDDINGS_STUCK_SWEEP_QUEUE_NAME,
)

export const DOCUMENT_EMBEDDINGS_STUCK_SWEEP_JOB_NAME = "sweep-stuck-embeddings"

export const DOCUMENT_EMBEDDINGS_STUCK_SWEEP_SCHEDULER_ID = "document-embeddings-stuck-sweep"

/** User-visible reason when a document stays queued or processing too long. */
export const DOCUMENT_EMBEDDINGS_STUCK_TIMEOUT_ERROR_MESSAGE =
  "Document embedding did not complete within the allowed time."

export const DOCUMENT_EMBEDDINGS_STUCK_SWEEP_BATCH_LIMIT = 500
