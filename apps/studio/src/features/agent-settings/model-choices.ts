import { hasOwnKey } from "@bayes-platform/frontend-lib"
import type { AgentModelsOutputDto, SpeechTaskDto } from "@bayes-platform/studio-contracts"
import { describeModelOptionFields } from "@/lib/model-options"

/** The model an agent runs: a model of the platform, or a model its workspace added. */
export type ModelChoice = { model: string; customModelId: string | null }

/** What the badges of a model say, in the order they are shown. */
export type ModelTag = "recommended" | "outsideEu" | "selfHosted" | "priority" | "reasoning"

/** A line of the model list. */
export type ModelOption = {
  value: string
  choice: ModelChoice
  /** The readable name, such as "Gemini 3.5 Flash", or the name of an added model. */
  name: string
  /** The technical id, shown small under the name. */
  modelId: string
  /** The heading it is listed under: its vendor, or `null` for a model the workspace added. */
  vendor: string | null
  tags: ModelTag[]
  /** Set when its provider retires it: the day (`YYYY-MM-DD`), the model to move to, and whether the day is past. */
  retirement: { day: string; replacement: string; isPast: boolean } | null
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

/**
 * The name the apps show for each model, as the Studio of apps/web names them; the id stays
 * visible beside it. A model the list does not know yet shows its id alone.
 */
const MODEL_DISPLAY_NAMES = {
  "gemini-2.5-flash": "Gemini 2.5 Flash",
  "gemini-2.5-pro": "Gemini 2.5 Pro",
  "gemini-3.1-flash-lite": "Gemini 3.1 Flash Lite",
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash Lite",
  "gemini-3.5-flash": "Gemini 3.5 Flash",
  "gemini-3.6-flash": "Gemini 3.6 Flash",
  "gemini-3.7-flash": "Gemini 3.7 Flash",
  "gemini-3.8-flash": "Gemini 3.8 Flash",
  "gemini-4-argon": "Gemini 4 Argon",
  "gemini-4-carbon": "Gemini 4 Carbon",
  "gemini-4-hydrogen": "Gemini 4 Hydrogen",
  "google/medgemma-27b-it": "MedGemma 27B",
  "google/gemma-4-26b-A4B-it": "Gemma 4 26B",
  "google/gemma-4-31B-it": "Gemma 4 31B",
  "mistralai/Mistral-Small-3.1-24B-Instruct-2503": "Mistral Small 3.1",
  "mistralai/Mistral-Small-3.2-24B-Instruct-2506": "Mistral Small 3.2",
  "Qwen/Qwen3.8-27B": "Qwen 3.8 27B",
  "claude-sonnet-5-5": "Claude Sonnet 5.5",
  "claude-haiku-5-5": "Claude Haiku 5.5",
  "claude-opus-5": "Claude Opus 5",
  "claude-opus-5-5": "Claude Opus 5.5",
  "gpt-5.4": "GPT-5.4",
  "gpt-5.4-mini": "GPT-5.4 mini",
} as const

/** The providers whose models take a priority tier, as the API knows them. */
const PRIORITY_TIER_PROVIDERS: readonly string[] = ["VERTEX-3", "VERTEX-4", "OPENAI"]

const vendorOf = (provider: string): string =>
  hasOwnKey(PROVIDER_VENDORS, provider) ? PROVIDER_VENDORS[provider] : provider

/** The readable name of a model of the platform, or its id when it has none here. */
export const modelNameOf = (model: string): string =>
  hasOwnKey(MODEL_DISPLAY_NAMES, model) ? MODEL_DISPLAY_NAMES[model] : model

/** The value of a choice in the list: an added model is told apart by a prefix. */
export const valueOfChoice = ({ model, customModelId }: ModelChoice): string =>
  customModelId ? `custom:${customModelId}` : model

/**
 * The lines of the model list: the models of the platform the project offers, grouped by vendor
 * in catalog order, then the models the workspace added. The agent's current model stays listed,
 * off, once the project no longer offers it.
 */
export function modelOptionsOf(
  catalog: AgentModelsOutputDto,
  current: ModelChoice,
  {
    priorityModel = null,
    today = new Date().toISOString().slice(0, 10),
  }: {
    /** The model of the platform the agent calls on the priority tier, or `null` when it is off. */
    priorityModel?: string | null
    /** The day (`YYYY-MM-DD`) a retirement is compared with. */
    today?: string
  } = {},
): ModelOption[] {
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
      if (entry.model === priorityModel) tags.push("priority")
      if (describeModelOptionFields(entry.optionsSchema).thinkingLevel) tags.push("reasoning")
      return {
        value: valueOfChoice(choice),
        choice,
        name: modelNameOf(entry.model),
        modelId: entry.model,
        vendor: vendorOf(entry.provider),
        tags,
        retirement: entry.deprecation
          ? {
              day: entry.deprecation.deprecatedOn,
              replacement: modelNameOf(entry.deprecation.recommendedReplacement),
              isPast: entry.deprecation.deprecatedOn < today,
            }
          : null,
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
      name: customModel.name,
      modelId: customModel.baseModel,
      vendor: null,
      tags: ["selfHosted"],
      retirement: null,
      isDisabled: false,
    }
  })
  return [...byVendor, ...addedModels]
}

/**
 * The lines of the list of the speech models of a voice task: the speech models of the platform
 * that do it and the workspace offers, in catalog order, then the speech models the workspace
 * added for it. The agent's current model stays listed, off, once the workspace no longer offers
 * it. `current` is `null` while the task is off.
 */
export function speechOptionsOf(
  catalog: AgentModelsOutputDto,
  task: SpeechTaskDto,
  current: ModelChoice | null,
): ModelOption[] {
  const platformModels = catalog.speechModels
    .filter(
      (entry) =>
        entry.task === task &&
        (entry.isAvailable ||
          (current !== null && current.customModelId === null && entry.model === current.model)),
    )
    .map((entry): ModelOption => {
      const choice = { model: entry.model, customModelId: null }
      return {
        value: valueOfChoice(choice),
        choice,
        name: entry.displayName,
        modelId: entry.model,
        vendor: entry.vendor,
        tags: [],
        retirement: null,
        isDisabled: !entry.isAvailable,
      }
    })
  const addedModels = catalog.speechCustomModels
    .filter((customModel) => customModel.task === task)
    .map((customModel): ModelOption => {
      const choice = { model: customModel.baseModel, customModelId: customModel.id }
      return {
        value: valueOfChoice(choice),
        choice,
        name: customModel.name,
        modelId: customModel.baseModel,
        vendor: null,
        tags: ["selfHosted"],
        retirement: null,
        isDisabled: false,
      }
    })
  return [...platformModels, ...addedModels]
}

/** Lower case, without accents, so "génération" matches "generation". */
const searchTextOf = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()

/**
 * The lines that match a search: each word of the search must be in the name, the technical id
 * or the heading of the line. An empty search keeps every line.
 */
export function filterModelOptions(
  options: ModelOption[],
  search: string,
  /** The heading of the models the workspace added, in the person's language. */
  addedModelsHeading: string,
): ModelOption[] {
  const words = searchTextOf(search).split(/\s+/).filter(Boolean)
  if (words.length === 0) return options
  return options.filter((option) => {
    const text = searchTextOf(
      `${option.name} ${option.modelId} ${option.vendor ?? addedModelsHeading}`,
    )
    return words.every((word) => text.includes(word))
  })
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
  // A model the workspace added runs on a server of its own, which has no tier.
  if (choice.customModelId) return false
  const provider = modelEntryOf(catalog, choice.model)?.provider
  return provider !== undefined && PRIORITY_TIER_PROVIDERS.includes(provider)
}

/**
 * Whether the temperature of a model's options is one the model takes: a number within the range
 * of its options schema. A model with no temperature takes any options.
 */
export function isTemperatureValid(
  catalog: AgentModelsOutputDto,
  model: string,
  temperature: unknown,
): boolean {
  const range = describeModelOptionFields(
    modelEntryOf(catalog, model)?.optionsSchema ?? {},
  ).temperature
  if (!range) return true
  return (
    typeof temperature === "number" &&
    !Number.isNaN(temperature) &&
    (range.minimum === undefined || temperature >= range.minimum) &&
    (range.maximum === undefined || temperature <= range.maximum)
  )
}
