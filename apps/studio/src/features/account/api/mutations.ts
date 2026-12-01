import { type AcceptTermsInputDto, StudioAccountRoutes } from "@bayes-platform/studio-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import { meQueryOptions } from "./queries"

/** Accepts the current terms, then loads the person again, whom the Studio then opens to. */
export function useAcceptTerms() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: AcceptTermsInputDto) =>
      apiRequest(StudioAccountRoutes.acceptTerms, { body }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: meQueryOptions().queryKey }),
  })
}
