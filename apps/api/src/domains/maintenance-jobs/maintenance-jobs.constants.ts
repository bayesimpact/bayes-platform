import { AppConfig } from "@/config/app-config"

// Read when the file loads, for the decorators: Nest is not up yet.
const appConfig = AppConfig.fromEnvironment()

const DEFAULT_MAINTENANCE_JOBS_QUEUE_NAME = "maintenance-jobs"

export const MAINTENANCE_JOBS_QUEUE_NAME = appConfig.getString(
  "MAINTENANCE_JOBS_QUEUE_NAME",
  DEFAULT_MAINTENANCE_JOBS_QUEUE_NAME,
)

/** Injection token of the list of every registered maintenance job. */
export const MAINTENANCE_JOBS = Symbol("MAINTENANCE_JOBS")
