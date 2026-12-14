import type { MeOutputDto } from "@bayes-platform/studio-contracts"
import { useSuspenseQuery } from "@tanstack/react-query"
import { meQueryOptions } from "../api/queries"

/** The signed-in person, from the query the authenticated layout loaded. */
export function useMe(): MeOutputDto {
  return useSuspenseQuery(meQueryOptions()).data
}
