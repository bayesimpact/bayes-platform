import {
  type AgentModel,
  AgentModelDisplayNames,
  AgentModelToAgentProvider,
  AgentProviderVendors,
} from "@bayes-platform/api-contracts"
import type { BackofficeAgentModel } from "../backoffice.models"

function modelName(model: AgentModel): string {
  return AgentModelDisplayNames[model] ?? model
}

/** A workspace model shows its own name, and the platform model it is a type of beside it. */
export function agentModelLabel({ model, customModelName }: BackofficeAgentModel): string {
  return customModelName ? `${customModelName} (${modelName(model)})` : modelName(model)
}

/**
 * The vendor whose logo goes beside a model. A workspace model has the vendor of its type. A model
 * the contracts no longer know has none.
 */
export function agentModelVendor({ model }: Pick<BackofficeAgentModel, "model">): string | null {
  const provider = AgentModelToAgentProvider[model]
  return provider ? AgentProviderVendors[provider] : null
}
