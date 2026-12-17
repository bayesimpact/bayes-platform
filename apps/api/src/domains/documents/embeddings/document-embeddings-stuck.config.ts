import type { AppConfig } from "@/config/app-config"

/** Max age for `queued` / `processing` before the sweep marks the document as timed out. */
export function getDocumentEmbeddingStuckThresholdSeconds(appConfig: AppConfig): number {
  return appConfig.getPositiveInt("DOCUMENT_EMBEDDING_STUCK_THRESHOLD_SECONDS")
}

/** How often the BullMQ scheduler enqueues a stuck-embedding sweep job (Bull `every` uses ms internally). */
export function getDocumentEmbeddingStuckSweepIntervalSeconds(appConfig: AppConfig): number {
  return appConfig.getPositiveInt("DOCUMENT_EMBEDDING_STUCK_SWEEP_INTERVAL_SECONDS")
}
