import {
  type AgentParamsDto,
  type AgentVersionOutputDto,
  DOCUMENT_TAG_FILTER_VARIABLE,
} from "@bayes-platform/studio-contracts"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { documentTagsQueryOptions } from "../api/queries"

/** The version's document tag filter, which applies in the `tags` mode alone, as the API reads it. */
export function documentTagFilterOfVersion(version: AgentVersionOutputDto | null) {
  return version?.documentsRagMode === "tags" ? (version.documentTagFilter ?? null) : null
}

/**
 * The tag a playground conversation narrows its search to, when the version has a document tag
 * filter: the tags it may pick, the id of the one the person picked, and the value to send in
 * `DOCUMENT_TAG_FILTER_VARIABLE`. A pick left empty takes the filter's default tag; with none, the
 * API would refuse the conversation. While the tags load or failed to, the version's default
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
      defaultTagId: null,
      isMissing: false,
      hasMissingValue: false,
      variables: {},
      setPicked,
      markTriedToSend,
    }
  }
  // A tag the agent no longer searches would find nothing.
  const offeredTagIds = filter.tagIds.filter((tagId) => version.documentTagIds.includes(tagId))
  // The query sorts the tags by name.
  const options = (tags.data ?? [])
    .filter((tag) => offeredTagIds.includes(tag.id))
    .map((tag) => ({ id: tag.id, name: tag.name }))
  const defaultTagId =
    filter.defaultTagId && offeredTagIds.includes(filter.defaultTagId) ? filter.defaultTagId : null
  // A pick the version does not offer, made on another version, is no pick.
  const value = offeredTagIds.includes(picked) ? picked : ""
  const hasMissingValue = !value && defaultTagId === null
  const variables: Record<string, string> = {}
  if (value) variables[DOCUMENT_TAG_FILTER_VARIABLE] = value
  return {
    filter,
    options,
    isLoading: tags.isPending,
    isError: tags.isError,
    retry: () => void tags.refetch(),
    picked: value,
    defaultTagId,
    isMissing: hasTriedToSend && hasMissingValue,
    hasMissingValue,
    /** The variable to send, with the id of the picked tag: none while the default applies. */
    variables,
    setPicked,
    markTriedToSend,
  }
}
