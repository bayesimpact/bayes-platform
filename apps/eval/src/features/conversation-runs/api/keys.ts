import type { ConversationRunParamsDto, ProjectParamsDto } from "@bayes-platform/eval-contracts"
import {
  CONVERSATION_RUNS_QUERY_KEY,
  conversationRunQueryKeyOf,
  conversationRunsOfProjectKey,
  judgeInstructionsQueryKeyOf,
} from "@/lib/run-query-keys"

export const conversationRunKeys = {
  all: CONVERSATION_RUNS_QUERY_KEY,
  ofProject: conversationRunsOfProjectKey,
  /** A run and its records. */
  ofRun: (run: ConversationRunParamsDto) =>
    conversationRunQueryKeyOf(run.evaluationConversationRunId),
  detail: (run: ConversationRunParamsDto) => [...conversationRunKeys.ofRun(run), "detail"] as const,
  records: (run: ConversationRunParamsDto) =>
    [...conversationRunKeys.ofRun(run), "records"] as const,
  projectModels: (project: ProjectParamsDto) =>
    [...conversationRunKeys.all, "models", project.projectId] as const,
  /** The project's saved instructions for the judge. */
  judgeInstructions: judgeInstructionsQueryKeyOf,
}
