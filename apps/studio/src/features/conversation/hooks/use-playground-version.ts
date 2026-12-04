import type { AgentParamsDto, AgentVersionOutputDto } from "@bayes-platform/studio-contracts"
import { useQuery } from "@tanstack/react-query"
import { useSyncExternalStore } from "react"
import { agentVersionsQueryOptions } from "../api/queries"
import {
  chosenRevisionOf,
  effectiveVersionOf,
  subscribeToChosenRevisions,
} from "../playground-version"

/** The versions of an agent's settings, and the one its playground runs. */
export type PlaygroundVersion = {
  /** Empty while the versions load, and for a person who may not read the agent's settings. */
  versions: AgentVersionOutputDto[]
  version: AgentVersionOutputDto | null
}

/** The version the playground of an agent runs, which follows the person's choice. */
export function usePlaygroundVersion(agent: AgentParamsDto): PlaygroundVersion {
  // useQuery: optional data, shown once known, which must not hold the playground back.
  const { data } = useQuery(agentVersionsQueryOptions(agent))
  const chosenRevision = useSyncExternalStore(subscribeToChosenRevisions, () =>
    chosenRevisionOf(agent.agentId),
  )
  const versions = data ?? []
  return { versions, version: effectiveVersionOf(versions, chosenRevision) }
}
