import {
  EVAL_SCHEDULED_RUNS_FEATURE_FLAG,
  type ProjectParamsDto,
} from "@bayes-platform/eval-contracts"
import { startQuery } from "@bayes-platform/frontend-lib"
import type { QueryClient } from "@tanstack/react-query"
import { type EvaluationAgent, hasProjectFeature } from "@/features/agents"
import { schedulesQueryOptions } from "./api/queries"

/** Start the optional schedule list without delaying access to the records or manual runs. */
export function loadSchedules(
  client: QueryClient,
  project: ProjectParamsDto,
  agent: EvaluationAgent,
) {
  if (hasProjectFeature(agent.project, EVAL_SCHEDULED_RUNS_FEATURE_FLAG)) {
    startQuery(
      client,
      schedulesQueryOptions(project, agent.type === "conversation" ? "conversation" : "extraction"),
    )
  }
}
