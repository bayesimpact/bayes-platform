import { Button } from "@bayes-platform/app-ui/components/button"
import { DialogFooter } from "@bayes-platform/app-ui/components/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@bayes-platform/app-ui/components/field"
import { Input } from "@bayes-platform/app-ui/components/input"
import { RadioGroup, RadioGroupItem } from "@bayes-platform/app-ui/components/radio-group"
import { Textarea } from "@bayes-platform/app-ui/components/textarea"
import { Markdown } from "@bayes-platform/chat"
import {
  TEST_CASE_DATASET_NAME_MIN_LENGTH,
  type TestCaseDatasetOutputDto,
} from "@bayes-platform/studio-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { plural } from "@lingui/core/macro"
import { Trans, useLingui } from "@lingui/react/macro"
import { ThumbsDownIcon, ThumbsUpIcon } from "lucide-react"
import { useId } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"
import { z } from "zod"
import { ChoiceMenu } from "@/components/shared/ChoiceMenu"
import {
  judgeFormValuesOf,
  judgementOf,
  NEW_DATASET,
  type TestCaseJudgement,
  type TestCaseSource,
} from "../test-cases"

export type TestCaseJudgeStepProps = {
  source: TestCaseSource
  datasets: TestCaseDatasetOutputDto[]
  /** Whether the person may create a dataset for the record. */
  canCreateDataset: boolean
  /** What the person settled before going back from the review, if they did. */
  judgement: TestCaseJudgement | null
  onCancel: () => void
  onSubmit: (judgement: TestCaseJudgement) => void
}

/**
 * The rules of the first step: a bad answer says what is wrong, since its expected answer is
 * drafted from it, and a new dataset has a name long enough.
 */
const judgeFormSchema = z
  .object({
    verdict: z.enum(["good", "bad"]),
    comment: z.string().trim(),
    datasetId: z.string(),
    newDatasetName: z.string().trim(),
  })
  .refine((values) => values.verdict !== "bad" || values.comment.length > 0, { path: ["comment"] })
  .refine(
    (values) =>
      values.datasetId !== NEW_DATASET ||
      values.newDatasetName.length >= TEST_CASE_DATASET_NAME_MIN_LENGTH,
    { path: ["newDatasetName"] },
  )

/**
 * First step of saving a test case: whether the answer is good or bad, what makes it so, and
 * which dataset gets the record. Nothing is drafted until this is settled.
 */
export function TestCaseJudgeStep({
  source,
  datasets,
  canCreateDataset,
  judgement,
  onCancel,
  onSubmit,
}: TestCaseJudgeStepProps) {
  const { t } = useLingui()
  const id = useId()
  const form = useForm({
    resolver: zodResolver(judgeFormSchema),
    defaultValues: judgeFormValuesOf(source, datasets, judgement),
  })
  const verdict = useWatch({ control: form.control, name: "verdict" })
  const datasetId = useWatch({ control: form.control, name: "datasetId" })
  const isGood = verdict === "good"
  const minLength = TEST_CASE_DATASET_NAME_MIN_LENGTH
  const datasetChoices = [
    ...datasets.map((dataset) => {
      const count = dataset.recordCount
      const records = t({ message: plural(count, { one: "# record", other: "# records" }) })
      return { value: dataset.id, label: `${dataset.name} · ${records}` }
    }),
    ...(canCreateDataset ? [{ value: NEW_DATASET, label: t`New dataset` }] : []),
  ]
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={form.handleSubmit((values) => onSubmit(judgementOf(values)))}
    >
      {/* The answer being saved, which scrolls so a long one does not push the form away. */}
      <div className="max-h-40 overflow-y-auto rounded-md bg-muted/50 p-3 text-sm">
        <Markdown>{source.answer}</Markdown>
      </div>
      <Controller
        control={form.control}
        name="verdict"
        render={({ field }) => (
          <Field>
            <FieldLabel>
              <Trans>Is this the answer the agent should give?</Trans>
            </FieldLabel>
            <RadioGroup
              value={field.value}
              onValueChange={(value) => {
                if (value === "good" || value === "bad") field.onChange(value)
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <label
                htmlFor={`${id}-good`}
                className="flex cursor-pointer items-start justify-between gap-3 rounded-md border p-3 has-data-checked:border-primary"
              >
                <span className="flex flex-col gap-1">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <ThumbsUpIcon aria-hidden className="size-4" />
                    <Trans>Good answer</Trans>
                  </span>
                  <span className="text-sm text-muted-foreground">
                    <Trans>The answer becomes the reference the agent is graded against.</Trans>
                  </span>
                </span>
                <RadioGroupItem value="good" id={`${id}-good`} />
              </label>
              <label
                htmlFor={`${id}-bad`}
                className="flex cursor-pointer items-start justify-between gap-3 rounded-md border p-3 has-data-checked:border-primary"
              >
                <span className="flex flex-col gap-1">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <ThumbsDownIcon aria-hidden className="size-4" />
                    <Trans>Bad answer</Trans>
                  </span>
                  <span className="text-sm text-muted-foreground">
                    <Trans>Say what is wrong, and an LLM drafts the answer to aim for.</Trans>
                  </span>
                </span>
                <RadioGroupItem value="bad" id={`${id}-bad`} />
              </label>
            </RadioGroup>
          </Field>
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
              {source.feedback && !isGood ? (
                <Trans>Taken from the user's report. Edit it if it misses the point.</Trans>
              ) : isGood ? (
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
            <FieldLabel>
              <Trans comment="The dataset a test case is saved to">Dataset</Trans>
            </FieldLabel>
            <ChoiceMenu
              label={t({ message: "Dataset", comment: "The dataset a test case is saved to" })}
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
              <Input
                {...field}
                id={`${id}-dataset-name`}
                aria-invalid={fieldState.invalid}
                placeholder={t`Enter dataset name`}
              />
              {fieldState.invalid ? (
                <FieldError>
                  <Trans>A dataset name needs at least {minLength} characters.</Trans>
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
