/**
 * What a shared component needs of a mutation of TanStack Query, which a feature owns: the call,
 * with what to do once it ends, given what it answered, and whether it runs.
 */
export type MutationLike<TVariables, TData = unknown> = {
  mutate: (
    variables: TVariables,
    options?: { onSuccess?: (data: TData) => void; onError?: () => void },
  ) => void
  isPending: boolean
}
