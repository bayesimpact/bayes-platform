const DEFAULT_CONVERSATION_RETENTION_SWEEP_QUEUE_NAME = "conversation-retention-sweep"

export const CONVERSATION_RETENTION_SWEEP_QUEUE_NAME =
  process.env.CONVERSATION_RETENTION_SWEEP_QUEUE_NAME ??
  DEFAULT_CONVERSATION_RETENTION_SWEEP_QUEUE_NAME

export const CONVERSATION_RETENTION_SWEEP_JOB_NAME = "sweep-expired-conversations"

export const CONVERSATION_RETENTION_SWEEP_SCHEDULER_ID = "conversation-retention-sweep"

/** The erasure of the counters-only conversations: same queue and worker, a job of its own. */
export const COUNTERS_ONLY_SWEEP_JOB_NAME = "sweep-counters-only-conversations"

export const COUNTERS_ONLY_SWEEP_SCHEDULER_ID = "counters-only-conversations-sweep"

/** Erased at most this long after COUNTERS_ONLY_IDLE_MINUTES. */
export const COUNTERS_ONLY_SWEEP_INTERVAL_MS = 5 * 60 * 1000

/** Sessions fetched per batch; the sweep loops until drained. */
export const CONVERSATION_RETENTION_SWEEP_BATCH_LIMIT = 200

/** Safety cap on batches per run (200 x 100 = 20k sessions); leftovers wait for the next run. */
export const CONVERSATION_RETENTION_SWEEP_MAX_BATCHES_PER_RUN = 100

/** The purge log itself keeps 12 months of rows (#677). */
export const CONVERSATION_RETENTION_SWEEP_LOG_RETENTION_MONTHS = 12
