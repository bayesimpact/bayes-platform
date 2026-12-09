import type { ConversationDatasetSubsetOutputDto } from "@bayes-platform/eval-contracts"
import { ApiError } from "./api-client"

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

/** Whether a subset was chosen, then deleted: the person chooses again before anything is sent. */
export function isSubsetDeleted(
  subsets: Pick<ConversationDatasetSubsetOutputDto, "id">[],
  subsetId: string | null | undefined,
): boolean {
  return typeof subsetId === "string" && subsetOf(subsets, subsetId) === null
}

/**
 * The `subset` search param of a dataset's page that shows the records of no subset: no subset id
 * can be it.
 */
export const NO_SUBSET = "none"

/**
 * Whether the API refused a subset's name because another subset of the dataset has it, whatever
 * its case.
 */
export function isSubsetNameTaken(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409
}
