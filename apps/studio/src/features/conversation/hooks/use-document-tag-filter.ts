import { hasOwnKey } from "@bayes-platform/frontend-lib"
import {
  type AgentParamsDto,
  type AgentVersionOutputDto,
  DOCUMENT_TAG_FILTER_VARIABLE,
} from "@bayes-platform/studio-contracts"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { documentTagsQueryOptions } from "../api/queries"

/** The default of the filter: the version's default of its variable, else the filter's own. */
function defaultOf(version: AgentVersionOutputDto): string | null {
  const defaults = version.variables ?? {}
  const value = hasOwnKey(defaults, DOCUMENT_TAG_FILTER_VARIABLE)
    ? defaults[DOCUMENT_TAG_FILTER_VARIABLE]?.trim()
    : undefined
  return value || version.documentTagFilter?.defaultValue?.trim() || null
}

/** The version's document tag filter, which applies in the `tags` mode alone, as the API reads it. */
export function documentTagFilterOfVersion(version: AgentVersionOutputDto | null) {
  return version?.documentsRagMode === "tags" ? (version.documentTagFilter ?? null) : null
}

/**
 * The tag a playground conversation narrows its search to, when the version has a document tag
 * filter: the names of the tags it may pick, what the person picked, and the value to send in
 * `DOCUMENT_TAG_FILTER_VARIABLE`. A pick left empty takes the default; with none, the API would
 * refuse the conversation. While the names of the tags load or failed to, the version's default
 * still applies, and the page shows where they stand.
 */
export function useDocumentTagFilter(agent: AgentParamsDto, version: AgentVersionOutputDto | null) {
  const filter = documentTagFilterOfVersion(version)
  // useQuery: the names of the tags, needed only when the version has a document tag filter.
  const tags = useQuery({ ...documentTagsQueryOptions(agent), enabled: filter !== null })
  const [picked, setPicked] = useState("")
  const [hasTriedToSend, setHasTriedToSend] = useState(false)
  const markTriedToSend = () => setHasTriedToSend(true)
  if (!filter || !version) {
    return {
      filter: null,
      options: [],
      isLoading: false,
      isError: false,
      retry: () => undefined,
      picked: "",
      defaultValue: null,
      isMissing: false,
      hasMissingValue: false,
      variables: {},
      setPicked,
      markTriedToSend,
    }
  }
  const isKnown = tags.data !== undefined
  // A tag the agent no longer searches would find nothing. The query sorts the tags by name.
  const options = (tags.data ?? [])
    .filter((tag) => filter.tagIds.includes(tag.id) && version.documentTagIds.includes(tag.id))
    .map((tag) => tag.name)
  const fallback = defaultOf(version)
  const defaultValue = fallback && (!isKnown || options.includes(fallback)) ? fallback : null
  // A pick the version does not offer, made on another version, is no pick.
  const trimmed = picked.trim()
  const value = options.length === 0 || options.includes(trimmed) ? trimmed : ""
  const hasMissingValue = !value && defaultValue === null
  const variables: Record<string, string> = {}
  if (value) variables[DOCUMENT_TAG_FILTER_VARIABLE] = value
  return {
    filter,
    options,
    isLoading: tags.isPending,
    isError: tags.isError,
    retry: () => void tags.refetch(),
    picked: value,
    defaultValue,
    isMissing: hasTriedToSend && hasMissingValue,
    hasMissingValue,
    /** The variable to send, with the pick: none while the default applies. */
    variables,
    setPicked,
    markTriedToSend,
  }
}
