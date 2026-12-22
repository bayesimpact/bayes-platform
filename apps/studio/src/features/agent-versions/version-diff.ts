import type { AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import type { I18n, MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"

/** The fields of a version that change from one version to another, in the order they show. */
const AGENT_VERSION_DIFF_KEYS = [
  "instructions",
  "greetingMessage",
  "greetingMessagesByLocale",
  "model",
  "providerOptions",
  "documentsRagMode",
  "documentTagFilter",
  "outputJsonSchema",
  "fillFormEnabled",
  "priorityCallsEnabled",
  "variables",
  "embeddingModel",
  "followUpSuggestionsEnabled",
  "followUpSuggestionsInstructions",
  "followUpSuggestionsMax",
  "dictationModel",
  "readAloudModel",
] as const satisfies readonly (keyof AgentVersionOutputDto)[]

export type AgentVersionDiffKey = (typeof AGENT_VERSION_DIFF_KEYS)[number]

/** The name of each field, as the diff titles it. */
export const AGENT_VERSION_DIFF_LABELS = {
  instructions: msg({ message: "Instructions", comment: "The instructions of an agent" }),
  greetingMessage: msg({
    message: "Greeting",
    comment: "The first message of an agent in a conversation",
  }),
  greetingMessagesByLocale: msg({
    message: "Greeting by page language",
    comment: "The first message of an agent in a conversation, for each language of the page",
  }),
  model: msg({ message: "Model", comment: "The language model of an agent" }),
  providerOptions: msg({ message: "Model options", comment: "The options of an agent's model" }),
  documentsRagMode: msg({
    message: "Answer source",
    comment: "Which documents of its project an agent searches",
  }),
  documentTagFilter: msg({
    message: "Conversation scope",
    comment: "The document tags each conversation of an agent picks one of, to narrow its search",
  }),
  outputJsonSchema: msg({
    message: "Output JSON Schema",
    comment: "The form an agent fills during a conversation",
  }),
  fillFormEnabled: msg({
    message: "Form filling",
    comment: "Whether an agent fills a form during a conversation",
  }),
  priorityCallsEnabled: msg({
    message: "Priority calls",
    comment: "Whether an agent's calls to its model go first",
  }),
  variables: msg({
    message: "Prompt variables",
    comment: "The default values of the variables of an agent's instructions",
  }),
  embeddingModel: msg({
    message: "Embedding model",
    comment: "The model an agent searches its documents with",
  }),
  followUpSuggestionsEnabled: msg({
    message: "Follow-up questions",
    comment: "Whether an agent suggests follow-up questions",
  }),
  followUpSuggestionsInstructions: msg({
    message: "Follow-up question instructions",
    comment: "How an agent writes its follow-up questions",
  }),
  followUpSuggestionsMax: msg({
    message: "Most follow-up questions",
    comment: "How many follow-up questions an agent suggests at most",
  }),
  dictationModel: msg({
    message: "Dictation model",
    comment: "The speech model that turns what people dictate to an agent into text",
  }),
  readAloudModel: msg({
    message: "Read aloud model",
    comment: "The speech model that reads an agent's replies aloud",
  }),
} as const satisfies Record<AgentVersionDiffKey, MessageDescriptor>

/** The file name of each field: its extension picks the diff's highlighting. */
export const AGENT_VERSION_DIFF_FILE_NAMES = {
  instructions: "instructions.md",
  greetingMessage: "greeting.md",
  greetingMessagesByLocale: "greetings-by-language.json",
  model: "model.txt",
  providerOptions: "model-options.json",
  documentsRagMode: "documents.txt",
  documentTagFilter: "conversation-scope.txt",
  outputJsonSchema: "form.json",
  fillFormEnabled: "form-filling.txt",
  priorityCallsEnabled: "priority-calls.txt",
  variables: "prompt-variables.json",
  embeddingModel: "embedding-model.txt",
  followUpSuggestionsEnabled: "follow-up-suggestions.txt",
  followUpSuggestionsInstructions: "follow-up-suggestions.md",
  followUpSuggestionsMax: "follow-up-suggestions-max.txt",
  dictationModel: "dictation-model.txt",
  readAloudModel: "read-aloud-model.txt",
} as const satisfies Record<AgentVersionDiffKey, string>

const SWITCH_LABELS = {
  on: msg({ message: "Enabled", comment: "A setting of an agent that is turned on, in a diff" }),
  off: msg({ message: "Off", comment: "A setting of an agent that is turned off, in a diff" }),
} as const

/** The texts of a document tag filter, as the settings name its two parts. */
const DOCUMENT_TAG_FILTER_LABELS = {
  tags: msg({ message: "Tags a conversation can pick" }),
  // The settings' own message, whose comment the catalogs already hold.
  defaultTag: msg({ message: "Default", context: "document tag filter" }),
  noDefault: msg({ message: "No default: each conversation picks" }),
} as const

/** The names of a project's document tags, by id. */
export type DocumentTagNames = ReadonlyMap<string, string>

const NO_TAG_NAMES: DocumentTagNames = new Map()

/**
 * A document tag filter as text: its tags, then its default. A tag reads as its name and its id,
 * since two tags can share a name and an embed sends the id, and as its id alone while its name is
 * not known. The tags are sorted: their order in a version says nothing.
 */
function documentTagFilterText(
  filter: NonNullable<AgentVersionOutputDto["documentTagFilter"]>,
  i18n: I18n,
  tagNames: DocumentTagNames,
): string {
  const tagText = (tagId: string) => {
    const name = tagNames.get(tagId)
    return name ? `${name} (${tagId})` : tagId
  }
  const tags = filter.tagIds.map(tagText).sort((first, second) => first.localeCompare(second))
  const defaultTag = filter.defaultTagId
    ? tagText(filter.defaultTagId)
    : i18n._(DOCUMENT_TAG_FILTER_LABELS.noDefault)
  return [
    i18n._(DOCUMENT_TAG_FILTER_LABELS.tags),
    ...tags.map((tag) => `  ${tag}`),
    i18n._(DOCUMENT_TAG_FILTER_LABELS.defaultTag),
    `  ${defaultTag}`,
  ].join("\n")
}

/**
 * A field of a version as text, in the person's language: a switch as On or Off, an object as
 * indented JSON, nothing as an empty text. The document tag filter names its tags with `tagNames`.
 */
export function agentVersionFieldText(
  version: AgentVersionOutputDto,
  key: AgentVersionDiffKey,
  i18n: I18n,
  tagNames: DocumentTagNames = NO_TAG_NAMES,
): string {
  if (key === "documentTagFilter") {
    const filter = version.documentTagFilter
    return filter ? documentTagFilterText(filter, i18n, tagNames) : ""
  }
  const value = version[key]
  if (value === undefined || value === null) return ""
  if (typeof value === "boolean") return i18n._(value ? SWITCH_LABELS.on : SWITCH_LABELS.off)
  if (typeof value === "object") return JSON.stringify(value, null, 2)
  return String(value)
}

/**
 * The fields that differ from one version to the other. The names of the tags change nothing
 * here: a tag's text always holds its id.
 */
export function changedAgentVersionFields(
  before: AgentVersionOutputDto,
  after: AgentVersionOutputDto,
  i18n: I18n,
): AgentVersionDiffKey[] {
  return AGENT_VERSION_DIFF_KEYS.filter(
    (key) => agentVersionFieldText(before, key, i18n) !== agentVersionFieldText(after, key, i18n),
  )
}
