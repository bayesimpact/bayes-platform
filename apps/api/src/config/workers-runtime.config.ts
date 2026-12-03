import type { AppConfig } from "@/config/app-config"

const DEFAULT_WORKER_DOCLING_HEALTH_CHECK_TIMEOUT_MS = 30_000
const DEFAULT_WORKER_HEALTH_PORT = 8080

/** How long the Docling health check at boot may take before the workers give up. */
export function getWorkerDoclingHealthCheckTimeoutMs(appConfig: AppConfig): number {
  return appConfig.getPositiveInt(
    "WORKER_DOCLING_HEALTH_CHECK_TIMEOUT_MS",
    DEFAULT_WORKER_DOCLING_HEALTH_CHECK_TIMEOUT_MS,
  )
}

/**
 * Port of the workers health endpoint. WORKER_HEALTH_PORT wins over PORT, which
 * is what the platform sets for a process it believes serves HTTP.
 */
export function getWorkerHealthPort(appConfig: AppConfig): number {
  const variableName = appConfig.getRawString("WORKER_HEALTH_PORT") ? "WORKER_HEALTH_PORT" : "PORT"
  return appConfig.getPositiveInt(variableName, DEFAULT_WORKER_HEALTH_PORT)
}
