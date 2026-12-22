import type { AgentVersionOutputDto } from "@bayes-platform/eval-contracts"
import type { I18n, MessageDescriptor } from "@lingui/core"
import { msg } from "@lingui/core/macro"

/** The fields of a version that change from one version to another, in the order they show. */
const AGENT_VERSION_DIFF_KEYS = [
  "instructions",
  "greetingMessage",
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
] as const satisfies readonly (keyof AgentVersionOutputDto)[]

export type AgentVersionDiffKey = (typeof AGENT_VERSION_DIFF_KEYS)[number]

/** The name of each field, as the diff titles it. */
export const AGENT_VERSION_DIFF_LABELS = {
  instructions: msg({ message: "Instructions", comment: "The instructions of an agent" }),
  greetingMessage: msg({
    message: "Greeting",
    comment: "The first message of an agent in a conversation",
  }),
  model: msg({ message: "Model", comment: "The language model of an agent" }),
  providerOptions: msg({ message: "Model options", comment: "The options of an agent's model" }),
  documentsRagMode: msg({
    message: "Documents used",
    comment: "Which documents of its project an agent searches",
  }),
  documentTagFilter: msg({
    message: "Conversation scope",
    comment: "The document tags each conversation of an agent picks one of, to narrow its search",
  }),
  outputJsonSchema: msg({
    message: "Form",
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
    message: "Follow-up suggestions",
    comment: "Whether an agent suggests follow-up questions",
  }),
  followUpSuggestionsInstructions: msg({
    message: "Follow-up suggestions instructions",
    comment: "How an agent writes its follow-up questions",
  }),
  followUpSuggestionsMax: msg({
    message: "Follow-up suggestions at most",
    comment: "How many follow-up questions an agent suggests at most",
  }),
} as const satisfies Record<AgentVersionDiffKey, MessageDescriptor>

/** The file name of each field: its extension picks the diff's highlighting. */
export const AGENT_VERSION_DIFF_FILE_NAMES = {
  instructions: "instructions.md",
  greetingMessage: "greeting.md",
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
} as const satisfies Record<AgentVersionDiffKey, string>

const SWITCH_LABELS = {
  on: msg({ message: "On", comment: "A setting of an agent that is turned on, in a diff" }),
  off: msg({ message: "Off", comment: "A setting of an agent that is turned off, in a diff" }),
} as const

/** The texts of a document tag filter, as the Studio's settings name its two parts. */
const DOCUMENT_TAG_FILTER_LABELS = {
  tags: msg({
    message: "Tags a conversation can pick",
    comment: "The document tags each conversation of an agent picks one of",
  }),
  defaultTag: msg({
    message: "Default",
    context: "document tag filter",
    comment: "The tag a conversation takes when it picks none",
  }),
  noDefault: msg({
    message: "No default: each conversation picks",
    comment: "An agent's document tag filter has no tag a conversation takes by itself",
  }),
} as const

/**
 * A document tag filter as text: its tags, then its default. A tag reads as its name and its id,
 * since two tags can share a name and an embed sends the id. The tags are sorted: their order in
 * a version says nothing.
 */
function documentTagFilterText(
  filter: NonNullable<AgentVersionOutputDto["documentTagFilter"]>,
  i18n: I18n,
): string {
  const tagText = (tag: { id: string; name: string }) => `${tag.name} (${tag.id})`
  const tags = filter.options.map(tagText).sort((first, second) => first.localeCompare(second))
  const defaultTag = filter.options.find((tag) => tag.id === filter.defaultTagId)
  return [
    i18n._(DOCUMENT_TAG_FILTER_LABELS.tags),
    ...tags.map((tag) => `  ${tag}`),
    i18n._(DOCUMENT_TAG_FILTER_LABELS.defaultTag),
    `  ${defaultTag ? tagText(defaultTag) : i18n._(DOCUMENT_TAG_FILTER_LABELS.noDefault)}`,
  ].join("\n")
}

/**
 * A field of a version as text, in the person's language: a switch as On or Off, an object as
 * indented JSON, nothing as an empty text. The document tag filter reads as its tags and its
 * default.
 */
export function agentVersionFieldText(
  version: AgentVersionOutputDto,
  key: AgentVersionDiffKey,
  i18n: I18n,
): string {
  if (key === "documentTagFilter") {
    const filter = version.documentTagFilter
    return filter ? documentTagFilterText(filter, i18n) : ""
  }
  const value = version[key]
  if (value === undefined || value === null) return ""
  if (typeof value === "boolean") return i18n._(value ? SWITCH_LABELS.on : SWITCH_LABELS.off)
  if (typeof value === "object") return JSON.stringify(value, null, 2)
  return String(value)
}

/** The fields that differ from one version to the other. */
export function changedAgentVersionFields(
  before: AgentVersionOutputDto,
  after: AgentVersionOutputDto,
  i18n: I18n,
): AgentVersionDiffKey[] {
  return AGENT_VERSION_DIFF_KEYS.filter(
    (key) => agentVersionFieldText(before, key, i18n) !== agentVersionFieldText(after, key, i18n),
  )
}
