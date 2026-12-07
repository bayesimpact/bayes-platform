import type { ConversationDatasetSubsetOutputDto } from "@bayes-platform/eval-contracts"

/** A subset of a dataset by its id: none for no id, or for a subset deleted since. */
export function subsetOf<TSubset extends Pick<ConversationDatasetSubsetOutputDto, "id">>(
  subsets: TSubset[],
  subsetId: string | null | undefined,
): TSubset | null {
  return subsets.find((subset) => subset.id === subsetId) ?? null
}

/** A subset as a choice in a list: its name, then its number of records as the language writes it. */
export function subsetChoiceLabelOf(
  { name, recordCount }: Pick<ConversationDatasetSubsetOutputDto, "name" | "recordCount">,
  formatNumber: (value: number) => string,
): string {
  return `${name} (${formatNumber(recordCount)})`
}
