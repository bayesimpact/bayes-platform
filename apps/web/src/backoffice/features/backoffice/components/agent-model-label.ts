import { type AgentModel, AgentModelDisplayNames } from "@bayes-platform/api-contracts"
import type { BackofficeAgentModel } from "../backoffice.models"

function modelName(model: AgentModel): string {
  return AgentModelDisplayNames[model] ?? model
}

/** A workspace model shows its own name, and the platform model it is a type of beside it. */
export function agentModelLabel({ model, customModelName }: BackofficeAgentModel): string {
  return customModelName ? `${customModelName} (${modelName(model)})` : modelName(model)
}
