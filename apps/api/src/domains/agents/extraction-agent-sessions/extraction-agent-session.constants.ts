import { EXTRACTION_AGENT_SESSION_STATUS_CHANGED_CHANNEL_DTO } from "@bayes-platform/api-contracts"
import { AppConfig } from "@/config/app-config"

// Read when the file loads, for the decorators: Nest is not up yet.
const appConfig = AppConfig.fromEnvironment()

export const EXTRACTION_AGENT_SESSION_STATUS_CHANGED_CHANNEL =
  EXTRACTION_AGENT_SESSION_STATUS_CHANGED_CHANNEL_DTO

export const EXTRACTION_AGENT_SESSION_QUEUE_NAME = appConfig.getString(
  "EXTRACTION_AGENT_SESSION_QUEUE_NAME",
  "extraction-agent-session-queue",
)

export const EXTRACTION_AGENT_SESSION_EXECUTE_JOB_NAME = "extraction-agent-session-execute-job"
