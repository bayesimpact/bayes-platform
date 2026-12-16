import { Button } from "@bayes-platform/app-ui/components/button"
import { DialogFooter } from "@bayes-platform/app-ui/components/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { Markdown } from "@bayes-platform/chat"
import { DATASET_NAME_MIN_LENGTH } from "@bayes-platform/eval-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { plural } from "@lingui/core/macro"
import { Plural, Trans, useLingui } from "@lingui/react/macro"
import { useId, useState } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import { judgeFormSchema, NEW_DATASET } from "../schemas"
import {
  judgeFormValuesOf,
  judgementOf,
  type TestCaseDataset,
  type TestCaseJudgement,
} from "../test-cases"
import { TestCaseVerdictField } from "./TestCaseVerdictField"

export type TestCaseJudgeStepProps = {
  /** The answer being saved. */
  answer: string
  datasets: TestCaseDataset[]
  /** Whether the person may create a dataset for the record. */
  canCreateDataset: boolean
  /** What the person settled before they came back from the review, if they did. */
  judgement: TestCaseJudgement | null
  onCancel: () => void
  onSubmit: (judgement: TestCaseJudgement) => void
}

/**
 * The first step: whether the answer is good or bad, what makes it so, and which dataset gets the
 * record. Nothing is drafted before. The comment starts empty: what the tester thought of the
 * session stays hidden until the reviewer submitted their own review.
 */
export function TestCaseJudgeStep({
  answer,
  datasets: currentDatasets,
  canCreateDataset,
  judgement,
  onCancel,
  onSubmit,
}: TestCaseJudgeStepProps) {
  const { t } = useLingui()
  const id = useId()
  // The list as the step opened: a dataset deleted meanwhile stays the one picked, and the save
  // says it failed, rather than create another dataset in its place.
  const [datasets] = useState(currentDatasets)
  const form = useForm({
    resolver: zodResolver(judgeFormSchema),
    defaultValues: judgeFormValuesOf(datasets, judgement),
  })
  const verdict = useWatch({ control: form.control, name: "verdict" })
  const datasetId = useWatch({ control: form.control, name: "datasetId" })
  const isGood = verdict === "good"
  const datasetLabel = t({ message: "Dataset", comment: "The dataset a test case is saved to" })
  const datasetChoices = datasets.map((dataset) => {
    const count = dataset.recordCount
    const records = t({ message: plural(count, { one: "# record", other: "# records" }) })
    return { value: dataset.id, label: `${dataset.name} · ${records}` }
  })
  if (canCreateDataset) datasetChoices.push({ value: NEW_DATASET, label: t`New dataset` })
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={form.handleSubmit((values) => onSubmit(judgementOf(values, datasets)))}
    >
      {/* The answer scrolls in its own box, so a long one does not push the form away. */}
      <div className="max-h-40 overflow-y-auto rounded-md bg-muted/50 p-3 text-sm">
        <Markdown>{answer}</Markdown>
      </div>
      <Controller
        control={form.control}
        name="verdict"
        render={({ field }) => (
          <TestCaseVerdictField value={field.value} onChange={field.onChange} />
        )}
      />
      <Controller
        control={form.control}
        name="comment"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel htmlFor={`${id}-comment`}>
              {isGood ? (
                <Trans>What is good about this answer?</Trans>
              ) : (
                <Trans>What is wrong with this answer?</Trans>
              )}
            </FieldLabel>
            <Textarea
              {...field}
              id={`${id}-comment`}
              rows={3}
              aria-invalid={fieldState.invalid}
              placeholder={
                isGood
                  ? t`What the agent got right and must keep doing`
                  : t`What the agent got wrong, left out, or should not have said`
              }
            />
            <FieldDescription>
              {isGood ? (
                <Trans>
                  Optional. Kept with the test case, so whoever reads the dataset knows why this
                  answer is the reference.
                </Trans>
              ) : (
                <Trans>
                  An LLM turns it into the answer the agent should have given. Kept with the test
                  case.
                </Trans>
              )}
            </FieldDescription>
            {fieldState.invalid ? (
              <FieldError>
                <Trans>Say what is wrong with this answer.</Trans>
              </FieldError>
            ) : null}
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="datasetId"
        render={({ field }) => (
          <Field>
            <FieldLabel>{datasetLabel}</FieldLabel>
            <ChoiceMenu
              label={datasetLabel}
              value={field.value}
              options={datasetChoices}
              className="w-full"
              onChange={field.onChange}
            />
          </Field>
        )}
      />
      {datasetId === NEW_DATASET ? (
        <Controller
          control={form.control}
          name="newDatasetName"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor={`${id}-dataset-name`}>
                <Trans>New dataset name</Trans>
              </FieldLabel>
              <Input {...field} id={`${id}-dataset-name`} aria-invalid={fieldState.invalid} />
              {fieldState.invalid ? (
                <FieldError>
                  <Plural
                    value={DATASET_NAME_MIN_LENGTH}
                    one="Give the dataset a name of # character or more."
                    other="Give the dataset a name of # characters or more."
                  />
                </FieldError>
              ) : null}
            </Field>
          )}
        />
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          <Trans>Cancel</Trans>
        </Button>
        <Button type="submit">
          <Trans comment="Goes to the next step of a dialog">Next</Trans>
        </Button>
      </DialogFooter>
    </form>
  )
}
