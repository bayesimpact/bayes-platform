import { Field, FieldDescription, FieldLabel } from "@bayes-platform/app-ui/components/field"
import { NativeSelect, NativeSelectOption } from "@bayes-platform/app-ui/components/native-select"
import type { ConversationDatasetSubsetOutputDto } from "@bayes-platform/eval-contracts"
import { type ReactNode, useId } from "react"

export type SubsetFieldProps = {
  label: ReactNode
  /** The choice of no subset: the dataset alone for a record, the whole dataset for a run. */
  noneLabel: string
  /** The text of a subset in the list, such as its name and its number of records. */
  optionLabelOf: (subset: ConversationDatasetSubsetOutputDto) => string
  description?: ReactNode
  subsets: ConversationDatasetSubsetOutputDto[]
  /** The id of the chosen subset, `null` for none. */
  value: string | null
  onChange: (subsetId: string | null) => void
  onBlur?: () => void
}

/** The choice of a subset of a dataset, or of none, in a form. */
export function SubsetField({
  label,
  noneLabel,
  optionLabelOf,
  description,
  subsets,
  value,
  onChange,
  onBlur,
}: SubsetFieldProps) {
  const selectId = useId()
  return (
    <Field>
      <FieldLabel htmlFor={selectId}>{label}</FieldLabel>
      <NativeSelect
        id={selectId}
        value={value ?? ""}
        // The empty value is the choice of no subset.
        onChange={(event) => onChange(event.target.value || null)}
        onBlur={onBlur}
      >
        <NativeSelectOption value="">{noneLabel}</NativeSelectOption>
        {subsets.map((subset) => (
          <NativeSelectOption key={subset.id} value={subset.id}>
            {optionLabelOf(subset)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
    </Field>
  )
}
