import type {
  ConversationDatasetOutputDto,
  ConversationDatasetSubsetOutputDto,
} from "@bayes-platform/eval-contracts"
import { Trans, useLingui } from "@lingui/react/macro"
import type { Control } from "react-hook-form"
import { Controller } from "react-hook-form"
import type { z } from "zod"
import { RunScopeField } from "@/components/shared/RunScopeField"
import { SubsetField } from "@/components/shared/SubsetField"
import { subsetChoiceLabelOf } from "@/lib/dataset-subsets"
import type { conversationRunFormSchema } from "../schemas"

export type RunRecordsFieldsProps = {
  /** The control of the panel's form, built on this schema. */
  control: Control<z.input<typeof conversationRunFormSchema>>
  dataset: ConversationDatasetOutputDto
  /** The subset chosen, none for the whole dataset or a subset deleted since it was chosen. */
  subset: ConversationDatasetSubsetOutputDto | null
}

/**
 * The part of the form that starts an evaluation which says which records it asks: those of the
 * whole dataset or of one of its subsets, when it has some, and all of these or the first ones.
 */
export function RunRecordsFields({ control, dataset, subset }: RunRecordsFieldsProps) {
  const { t, i18n } = useLingui()
  const datasetRecordCount = dataset.recordCount
  const formattedCount = i18n.number(datasetRecordCount)
  return (
    <>
      {dataset.subsets.length > 0 ? (
        <Controller
          control={control}
          name="subsetId"
          render={({ field }) => (
            <SubsetField
              label={<Trans comment="Which part of a dataset an evaluation asks">Subset</Trans>}
              noneLabel={t({
                message: `The whole dataset (${formattedCount})`,
                comment:
                  "The choice of an evaluation of every record of a dataset, with their number",
              })}
              optionLabelOf={(choice) => subsetChoiceLabelOf(choice, (value) => i18n.number(value))}
              description={
                <Trans>An evaluation asks the records of one subset alone, or all of them.</Trans>
              }
              subsets={dataset.subsets}
              // What the choice shows is what the run asks: a subset deleted since is none.
              value={subset?.id ?? null}
              onChange={field.onChange}
              onBlur={field.onBlur}
            />
          )}
        />
      ) : null}
      <Controller
        control={control}
        name="scope"
        render={({ field: scopeField }) => (
          <Controller
            control={control}
            name="limitedCount"
            render={({ field: countField, fieldState }) => (
              <RunScopeField
                recordCount={subset?.recordCount ?? datasetRecordCount}
                subsetName={subset?.name ?? null}
                scope={scopeField.value}
                onScopeChange={scopeField.onChange}
                limitedCount={countField.value}
                onLimitedCountChange={countField.onChange}
                isLimitedCountInvalid={fieldState.invalid}
              />
            )}
          />
        )}
      />
    </>
  )
}
