import { hasOwnKey } from "@bayes-platform/frontend-lib"
import {
  type AgentParamsDto,
  type AgentVersionOutputDto,
  DOCUMENT_TAG_FILTER_VARIABLE,
} from "@bayes-platform/studio-contracts"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { documentTagsQueryOptions } from "../api/queries"

/** The default of the scope: the version's default of its variable, else the scope's own. */
function defaultOf(version: AgentVersionOutputDto): string | null {
  const defaults = version.variables ?? {}
  const value = hasOwnKey(defaults, DOCUMENT_TAG_FILTER_VARIABLE)
    ? defaults[DOCUMENT_TAG_FILTER_VARIABLE]?.trim()
    : undefined
  return value || version.documentTagFilter?.defaultValue?.trim() || null
}

/** The version's scope, which applies in the `tags` mode alone, as the API reads it. */
export function documentTagFilterOf(version: AgentVersionOutputDto | null) {
  return version?.documentsRagMode === "tags" ? (version.documentTagFilter ?? null) : null
}

/**
 * The tag a playground conversation narrows its search to, when the version has a document
 * scope: the names of the tags it may pick, what the person picked, and the value to send in
 * `DOCUMENT_TAG_FILTER_VARIABLE`. A pick left empty takes the default; with none, the API would refuse
 * the conversation.
 */
export function useDocumentTagFilter(agent: AgentParamsDto, version: AgentVersionOutputDto | null) {
  const scope = documentTagFilterOf(version)
  // useQuery: the names of the tags, needed only when the version has a document tag filter.
  const { data: tags = [] } = useQuery({
    ...documentTagsQueryOptions(agent),
    enabled: scope !== null,
  })
  const [picked, setPicked] = useState("")
  const [hasTriedToSend, setHasTriedToSend] = useState(false)
  if (!scope || !version) {
    return {
      scope: null,
      options: [],
      picked: "",
      defaultValue: null,
      isMissing: false,
      hasMissingValue: false,
      variables: {},
      setPicked,
      markTriedToSend: () => setHasTriedToSend(true),
    }
  }
  // A tag the agent no longer searches would find nothing.
  const options = tags
    .filter((tag) => scope.tagIds.includes(tag.id) && version.documentTagIds.includes(tag.id))
    .map((tag) => tag.name)
    .sort((first, second) => first.localeCompare(second))
  const fallback = defaultOf(version)
  const defaultValue = fallback && options.includes(fallback) ? fallback : null
  const value = picked.trim()
  const hasMissingValue = !value && defaultValue === null
  const variables: Record<string, string> = {}
  if (value) variables[DOCUMENT_TAG_FILTER_VARIABLE] = value
  return {
    scope,
    options,
    picked,
    defaultValue,
    isMissing: hasTriedToSend && hasMissingValue,
    hasMissingValue,
    /** The variable to send, with the pick: none while the default applies. */
    variables,
    setPicked,
    markTriedToSend: () => setHasTriedToSend(true),
  }
}
