import { hasOwnKey } from "@bayes-platform/frontend-lib"
import type { AgentModelsOutputDto } from "@bayes-platform/studio-contracts"

/** The model an agent runs: a model of the platform, or a model its workspace added. */
export type ModelChoice = { model: string; customModelId: string | null }

/** What a line of the model list says beside the model's name. */
export type ModelTag = "recommended" | "outsideEu" | "selfHosted"

/** A line of the model list. */
export type ModelOption = {
  value: string
  choice: ModelChoice
  /** The model's id, or the name of an added model. */
  label: string
  /** The heading it is listed under: its vendor, or `null` for a model the workspace added. */
  vendor: string | null
  tags: ModelTag[]
  /** The day its provider retires it (`YYYY-MM-DD`), when it does. */
  retiresOn: string | null
  /** The agent's current model, kept in the list once the project no longer offers it. */
  isDisabled: boolean
}

/** The vendor each provider's models are grouped under; an unknown provider keeps its own name. */
const PROVIDER_VENDORS = {
  VERTEX: "Google",
  "VERTEX-3": "Google",
  "VERTEX-4": "Google",
  GEMMA: "Google",
  "MED-GEMMA": "Google",
  MISTRAL: "Mistral",
  QWEN: "Qwen",
  ANTHROPIC: "Anthropic",
  OPENAI: "OpenAI",
} as const

/** The providers whose models take a priority tier, as the API knows them. */
const PRIORITY_TIER_PROVIDERS: readonly string[] = ["VERTEX-3", "VERTEX-4", "OPENAI"]

const vendorOf = (provider: string): string =>
  hasOwnKey(PROVIDER_VENDORS, provider) ? PROVIDER_VENDORS[provider] : provider

/** The value of a choice in the list: an added model is told apart by a prefix. */
export const valueOfChoice = ({ model, customModelId }: ModelChoice): string =>
  customModelId ? `custom:${customModelId}` : model

/**
 * The lines of the model list: the models of the platform the project offers, grouped by vendor
 * in catalog order, then the models the workspace added. The agent's current model stays listed,
 * off, once the project no longer offers it.
 */
export function modelOptionsOf(catalog: AgentModelsOutputDto, current: ModelChoice): ModelOption[] {
  const platformModels = catalog.models
    .filter(
      (entry) =>
        entry.isAvailable || (current.customModelId === null && entry.model === current.model),
    )
    .map((entry): ModelOption => {
      const choice = { model: entry.model, customModelId: null }
      const tags: ModelTag[] = []
      if (entry.model === catalog.defaults.agent) tags.push("recommended")
      if (entry.servedOutsideEu) tags.push("outsideEu")
      if (entry.selfHosted) tags.push("selfHosted")
      return {
        value: valueOfChoice(choice),
        choice,
        label: entry.model,
        vendor: vendorOf(entry.provider),
        tags,
        retiresOn: entry.deprecation?.deprecatedOn ?? null,
        isDisabled: !entry.isAvailable,
      }
    })
  const vendors = [...new Set(platformModels.map((option) => option.vendor))]
  const byVendor = [...platformModels].sort(
    (first, second) => vendors.indexOf(first.vendor) - vendors.indexOf(second.vendor),
  )
  const addedModels = catalog.customModels.map((customModel): ModelOption => {
    const choice = { model: customModel.baseModel, customModelId: customModel.id }
    return {
      value: valueOfChoice(choice),
      choice,
      label: customModel.name,
      vendor: null,
      tags: ["selfHosted"],
      retiresOn: null,
      isDisabled: false,
    }
  })
  return [...byVendor, ...addedModels]
}

/** The catalog's entry of a model of the platform, which a stored model may no longer have. */
export const modelEntryOf = (catalog: AgentModelsOutputDto, model: string) =>
  catalog.models.find((entry) => entry.model === model)

/** Whether the project still offers the agent's choice. */
export function isChoiceAvailable(catalog: AgentModelsOutputDto, choice: ModelChoice): boolean {
  if (choice.customModelId) {
    return catalog.customModels.some((customModel) => customModel.id === choice.customModelId)
  }
  return modelEntryOf(catalog, choice.model)?.isAvailable === true
}

/** Whether a model of the platform takes the priority tier of its provider. */
export function hasPriorityTier(catalog: AgentModelsOutputDto, choice: ModelChoice): boolean {
  if (choice.customModelId) return false
  const provider = modelEntryOf(catalog, choice.model)?.provider
  return provider !== undefined && PRIORITY_TIER_PROVIDERS.includes(provider)
}
