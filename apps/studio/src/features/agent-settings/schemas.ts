import {
  type AgentDocumentTagFilterDto,
  type AgentModelsOutputDto,
  type AgentVersionOutputDto,
  agentDocumentTagFilterSchema,
  agentSettingsFieldsSchema,
  FOLLOW_UP_SUGGESTIONS_INSTRUCTIONS_MAX_LENGTH,
  GREETING_MESSAGE_MAX_LENGTH,
  type UpdateAgentSettingsInputDto,
} from "@bayes-platform/studio-contracts"
import { z } from "zod"
import { readModelOption } from "@/lib/model-options"
import { extractPromptVariables } from "@/lib/prompt-variables"
import { isTemperatureValid } from "./model-choices"
import { readOutputSchema } from "./output-schema"

const fields = agentSettingsFieldsSchema.shape
const tagFilterFields = agentDocumentTagFilterSchema.shape

/**
 * The fields of the document tag filter, with the rules of the contracts: whether each conversation
 * narrows the search to one of the agent's tags it picks, which, in the `tags` mode alone and
 * among `documentTagIds`, and the id of the tag a conversation takes when it picks none, ""
 * for none. The form's `.refine` asks one tag at least.
 */
const documentTagFilterFieldsSchema = z.object({
  documentsRagMode: fields.documentsRagMode,
  documentTagIds: fields.documentTagIds,
  documentTagFilterEnabled: z.boolean(),
  documentTagFilterTagIds: z.array(tagFilterFields.tagIds.element).max(100),
  documentTagFilterDefault: z.union([tagFilterFields.tagIds.element, z.literal("")]),
})

/** The fields the document tag filter is read from. */
type DocumentTagFilterFields = z.output<typeof documentTagFilterFieldsSchema>

/**
 * The settings the panel edits, as its fields hold them: a text field holds "" where the API
 * takes `null`, a variable with no default holds "", and the form or the output is kept as it is
 * stored. The rules are those of the contracts, with the two the API checks across fields.
 */
const agentSettingsFormSchema = z
  .object({
    instructions: fields.instructions,
    greetingMessage: z.string().max(GREETING_MESSAGE_MAX_LENGTH),
    /** One greeting per page language added, in the order they were added: none at first. */
    greetingMessagesByLocale: z.record(z.string(), z.string().max(GREETING_MESSAGE_MAX_LENGTH)),
    variables: z.record(z.string(), z.string()),
    memoryMode: fields.memoryMode,
    model: fields.model,
    customModelId: fields.customModelId,
    providerOptions: fields.providerOptions,
    priorityCallsEnabled: fields.priorityCallsEnabled,
    embeddingModel: fields.embeddingModel,
    ...documentTagFilterFieldsSchema.shape,
    resourceLibraryIds: z.array(z.string()),
    fillFormEnabled: fields.fillFormEnabled,
    // Keep unfinished JSON across tab changes, but never send it to the API.
    outputJsonSchema: z
      .union([z.record(z.string(), z.unknown()), z.string()])
      .optional()
      .refine((value): boolean => typeof value !== "string"),
    followUpSuggestionsEnabled: fields.followUpSuggestionsEnabled,
    followUpSuggestionsInstructions: z.string().max(FOLLOW_UP_SUGGESTIONS_INSTRUCTIONS_MAX_LENGTH),
    followUpSuggestionsMax: fields.followUpSuggestionsMax,
    dictationModel: fields.dictationModel,
    dictationCustomModelId: fields.dictationCustomModelId,
    readAloudModel: fields.readAloudModel,
    readAloudCustomModelId: fields.readAloudCustomModelId,
  })
  .refine((values) => values.documentsRagMode !== "tags" || values.documentTagIds.length > 0, {
    path: ["documentTagIds"],
  })
  .refine((values) => documentTagFilterOf(values) !== null || !isDocumentTagFilterAsked(values), {
    path: ["documentTagFilterTagIds"],
  })
  .refine(
    (values) => !values.fillFormEnabled || readOutputSchema(values.outputJsonSchema) !== null,
    { path: ["outputJsonSchema"] },
  )

export type AgentSettingsFormValues = z.output<typeof agentSettingsFormSchema>

/**
 * The rules of the form with the one that needs the project's model catalog: the temperature is
 * a number within the range of the model picked. Until the catalog is known, the form keeps its
 * other rules.
 */
export function agentSettingsFormSchemaFor(catalog: AgentModelsOutputDto | undefined) {
  if (!catalog) return agentSettingsFormSchema
  return agentSettingsFormSchema.refine(
    (values) =>
      isTemperatureValid(
        catalog,
        values.model,
        readModelOption(values.providerOptions, ["temperature"]),
      ),
    { path: ["providerOptions"] },
  )
}

/** What the panel's fields hold for a version of the agent's settings. */
export function formValuesOf(version: AgentVersionOutputDto): AgentSettingsFormValues {
  return {
    instructions: version.instructions,
    greetingMessage: version.greetingMessage ?? "",
    greetingMessagesByLocale: version.greetingMessagesByLocale ?? {},
    variables: version.variables ?? {},
    memoryMode: version.memoryMode,
    model: version.model,
    customModelId: version.customModelId,
    providerOptions: version.providerOptions,
    priorityCallsEnabled: version.priorityCallsEnabled,
    embeddingModel: version.embeddingModel,
    documentsRagMode: version.documentsRagMode,
    documentTagIds: version.documentTagIds,
    documentTagFilterEnabled: Boolean(version.documentTagFilter),
    documentTagFilterTagIds: version.documentTagFilter?.tagIds ?? [],
    documentTagFilterDefault: version.documentTagFilter?.defaultTagId ?? "",
    resourceLibraryIds: version.resourceLibraryIds,
    fillFormEnabled: version.fillFormEnabled,
    outputJsonSchema: version.outputJsonSchema,
    followUpSuggestionsEnabled: version.followUpSuggestionsEnabled,
    followUpSuggestionsInstructions: version.followUpSuggestionsInstructions ?? "",
    followUpSuggestionsMax: version.followUpSuggestionsMax,
    dictationModel: version.dictationModel,
    dictationCustomModelId: version.dictationCustomModelId,
    readAloudModel: version.readAloudModel,
    readAloudCustomModelId: version.readAloudCustomModelId,
  }
}

/** The defaults to send: those of the variables the instructions declare, the blank ones left out. */
function declaredDefaultsOf(values: AgentSettingsFormValues): Record<string, string> | null {
  const defaults = new Map(Object.entries(values.variables))
  const entries = extractPromptVariables(values.instructions).flatMap((name) => {
    const value = defaults.get(name)?.trim()
    return value ? [[name, value] as const] : []
  })
  return entries.length > 0 ? Object.fromEntries(entries) : null
}

/** Whether the document tag filter is on, in the `tags` mode, which alone has one. */
function isDocumentTagFilterOn(values: DocumentTagFilterFields): boolean {
  return values.documentTagFilterEnabled && values.documentsRagMode === "tags"
}

/** Whether the person asks for a document tag filter: an agent with one tag has no pick to offer. */
function isDocumentTagFilterAsked(values: DocumentTagFilterFields): boolean {
  return isDocumentTagFilterOn(values) && values.documentTagIds.length > 1
}

/**
 * Whether a document tag filter is on for an agent with too few tags to show its fields: one
 * stored before the filter asked for two tags. The save that takes it away turns it off.
 */
export function isDocumentTagFilterHidden(values: DocumentTagFilterFields): boolean {
  return isDocumentTagFilterOn(values) && values.documentTagIds.length < 2
}

/**
 * The document tag filter these fields describe: its tags among the agent's, as the API keeps
 * them, with its default when that tag is still one of them. An empty list is no filter: the
 * form refuses it, and the API would.
 */
function documentTagFilterAmongTags(
  values: DocumentTagFilterFields,
): AgentDocumentTagFilterDto | null {
  const tagIds = values.documentTagFilterTagIds.filter((tagId) =>
    values.documentTagIds.includes(tagId),
  )
  if (tagIds.length === 0) return null
  const defaultTagId = values.documentTagFilterDefault
  return { tagIds, defaultTagId: tagIds.includes(defaultTagId) ? defaultTagId : null }
}

/** The document tag filter to send: `null` when it is off, outside the `tags` mode or not asked. */
function documentTagFilterOf(values: DocumentTagFilterFields): AgentDocumentTagFilterDto | null {
  return isDocumentTagFilterAsked(values) ? documentTagFilterAmongTags(values) : null
}

/**
 * The document tag filter the draft holds for the values last saved. It can hold one the form no
 * longer asks for, with a single tag: comparing with it is what sends its removal.
 */
function storedDocumentTagFilterOf(
  saved: DocumentTagFilterFields,
): AgentDocumentTagFilterDto | null {
  return isDocumentTagFilterOn(saved) ? documentTagFilterAmongTags(saved) : null
}

/**
 * The greetings by page language to send: the blank ones left out, and `null` when none is left,
 * as the API stores them.
 */
function greetingsByLocaleOf(values: AgentSettingsFormValues): Record<string, string> | null {
  const entries = Object.entries(values.greetingMessagesByLocale).filter(([, text]) => text.trim())
  return entries.length > 0 ? Object.fromEntries(entries) : null
}

/** Whether two values of the form hold the same, as their JSON says. */
export const isSame = (first: unknown, second: unknown): boolean =>
  JSON.stringify(first) === JSON.stringify(second)

/**
 * The change to send to the draft: the settings whose fields differ from what was last saved,
 * and nothing else, so a save never writes over a setting the person did not touch.
 */
export function draftChangesOf(
  values: AgentSettingsFormValues,
  saved: AgentSettingsFormValues,
  { hasPromptVariables } = { hasPromptVariables: true },
): UpdateAgentSettingsInputDto {
  const changes: UpdateAgentSettingsInputDto = {}
  if (values.instructions !== saved.instructions) changes.instructions = values.instructions
  if (values.greetingMessage !== saved.greetingMessage) {
    changes.greetingMessage = values.greetingMessage.trim() ? values.greetingMessage : null
  }
  if (!isSame(values.greetingMessagesByLocale, saved.greetingMessagesByLocale)) {
    changes.greetingMessagesByLocale = greetingsByLocaleOf(values)
  }
  // Editing instructions must not clear defaults a disabled feature hides.
  if (hasPromptVariables) {
    const defaults = declaredDefaultsOf(values)
    if (!isSame(defaults, declaredDefaultsOf(saved))) changes.variables = defaults
  }
  if (values.memoryMode !== saved.memoryMode) changes.memoryMode = values.memoryMode
  // A model goes with its added model, or with none: the API reads the two together.
  if (values.model !== saved.model || values.customModelId !== saved.customModelId) {
    changes.model = values.model
    changes.customModelId = values.customModelId
  }
  if (!isSame(values.providerOptions, saved.providerOptions)) {
    changes.providerOptions = values.providerOptions
  }
  if (values.priorityCallsEnabled !== saved.priorityCallsEnabled) {
    changes.priorityCallsEnabled = values.priorityCallsEnabled
  }
  if (values.embeddingModel !== saved.embeddingModel) changes.embeddingModel = values.embeddingModel
  // The documents an agent searches go together: their mode, their tags, and which tags join or
  // leave, which the API asks for beside the list.
  if (
    values.documentsRagMode !== saved.documentsRagMode ||
    !isSame(values.documentTagIds, saved.documentTagIds)
  ) {
    changes.documentsRagMode = values.documentsRagMode
    changes.documentTagIds = values.documentTagIds
    changes.tagsToAdd = values.documentTagIds.filter((id) => !saved.documentTagIds.includes(id))
    changes.tagsToRemove = saved.documentTagIds.filter((id) => !values.documentTagIds.includes(id))
  }
  // The API also drops what a new mode or new tags leave out of the stored scope.
  const documentTagFilter = documentTagFilterOf(values)
  if (!isSame(documentTagFilter, storedDocumentTagFilterOf(saved)))
    changes.documentTagFilter = documentTagFilter
  if (!isSame(values.resourceLibraryIds, saved.resourceLibraryIds)) {
    changes.resourceLibraryIds = values.resourceLibraryIds
  }
  // The fillForm tool goes with its form: the API refuses the tool on without one.
  const outputSchema = readOutputSchema(values.outputJsonSchema)
  const hasNewSchema = !isSame(values.outputJsonSchema, saved.outputJsonSchema)
  if (values.fillFormEnabled !== saved.fillFormEnabled) {
    changes.fillFormEnabled = values.fillFormEnabled
  }
  if (outputSchema && (hasNewSchema || changes.fillFormEnabled === true)) {
    changes.outputJsonSchema = outputSchema
  }
  if (values.followUpSuggestionsEnabled !== saved.followUpSuggestionsEnabled) {
    changes.followUpSuggestionsEnabled = values.followUpSuggestionsEnabled
  }
  if (values.followUpSuggestionsInstructions !== saved.followUpSuggestionsInstructions) {
    changes.followUpSuggestionsInstructions = values.followUpSuggestionsInstructions.trim() || null
  }
  if (values.followUpSuggestionsMax !== saved.followUpSuggestionsMax) {
    changes.followUpSuggestionsMax = values.followUpSuggestionsMax
  }
  // A speech model goes with its added model, or with none, as the model of the answers does.
  if (
    values.dictationModel !== saved.dictationModel ||
    values.dictationCustomModelId !== saved.dictationCustomModelId
  ) {
    changes.dictationModel = values.dictationModel
    changes.dictationCustomModelId = values.dictationCustomModelId
  }
  if (
    values.readAloudModel !== saved.readAloudModel ||
    values.readAloudCustomModelId !== saved.readAloudCustomModelId
  ) {
    changes.readAloudModel = values.readAloudModel
    changes.readAloudCustomModelId = values.readAloudCustomModelId
  }
  return changes
}
