import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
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
  /**
   * The text of a chosen subset deleted since, which stays chosen until the person picks again;
   * none drops it from the list, as no subset.
   */
  deletedLabel?: string
  /** What is wrong with the choice, under it. */
  error?: ReactNode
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
  deletedLabel,
  error,
  onChange,
  onBlur,
}: SubsetFieldProps) {
  const selectId = useId()
  const isDeleted = value !== null && !subsets.some((subset) => subset.id === value)
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={selectId}>{label}</FieldLabel>
      <NativeSelect
        id={selectId}
        value={isDeleted && deletedLabel === undefined ? "" : (value ?? "")}
        aria-invalid={error ? true : undefined}
        // The empty value is the choice of no subset.
        onChange={(event) => onChange(event.target.value || null)}
        onBlur={onBlur}
      >
        {isDeleted && value !== null && deletedLabel !== undefined ? (
          <NativeSelectOption value={value} disabled>
            {deletedLabel}
          </NativeSelectOption>
        ) : null}
        <NativeSelectOption value="">{noneLabel}</NativeSelectOption>
        {subsets.map((subset) => (
          <NativeSelectOption key={subset.id} value={subset.id}>
            {optionLabelOf(subset)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  )
}
