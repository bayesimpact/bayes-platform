import type { ConversationDatasetSubsetOutputDto } from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import { SubsetField } from "@/components/shared/SubsetField"
import { isSubsetDeleted } from "@/lib/dataset-subsets"

export type RecordSubsetFieldProps = {
  /** The subsets of the dataset: none hides the choice, unless the chosen one was deleted. */
  subsets: ConversationDatasetSubsetOutputDto[]
  /** The id of the chosen subset, `null` for the dataset alone. */
  value: string | null
  onChange: (subsetId: string | null) => void
  onBlur?: () => void
}

/**
 * The subset a record goes to, in the dialogs of the records. A subset deleted since it was chosen
 * stays chosen, with what to do, until the person picks again: the dialog sends nothing meanwhile.
 */
export function RecordSubsetField({ subsets, value, onChange, onBlur }: RecordSubsetFieldProps) {
  const { t } = useLingui()
  const isDeleted = isSubsetDeleted(subsets, value)
  if (subsets.length === 0 && !isDeleted) return null
  return (
    <SubsetField
      label={<Trans comment="The subset of a dataset a record belongs to">Subset</Trans>}
      noneLabel={t({
        message: "None: the dataset alone",
        comment: "The choice of no subset for a record of a dataset",
      })}
      optionLabelOf={(subset) => subset.name}
      subsets={subsets}
      value={value}
      deletedLabel={t({
        message: "Deleted subset",
        comment: "A subset that was chosen in a form, then deleted",
      })}
      error={
        isDeleted ? (
          <Trans>This subset was deleted. Choose where the record goes again.</Trans>
        ) : null
      }
      onChange={onChange}
      onBlur={onBlur}
    />
  )
}
