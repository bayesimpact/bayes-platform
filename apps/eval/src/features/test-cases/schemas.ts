import {
  createReviewerTestCaseInputSchema,
  DATASET_NAME_MIN_LENGTH,
} from "@bayes-platform/eval-contracts"
import { z } from "zod"

/** The choice of the dataset menu that creates a dataset with the record. */
export const NEW_DATASET = "new"

/**
 * The first step: a bad answer says what is wrong, since its expected answer is drafted from it,
 * and a new dataset has a name long enough.
 */
export const judgeFormSchema = z
  .object({
    verdict: z.enum(["good", "bad"]),
    comment: z.string().trim(),
    datasetId: z.string(),
    newDatasetName: z.string().trim(),
  })
  .refine(({ verdict, comment }) => verdict === "good" || comment.length > 0, {
    path: ["comment"],
  })
  .refine(
    ({ datasetId, newDatasetName }) =>
      datasetId !== NEW_DATASET || newDatasetName.length >= DATASET_NAME_MIN_LENGTH,
    { path: ["newDatasetName"] },
  )

export type JudgeFormValues = z.output<typeof judgeFormSchema>

/** The second step: the texts of the record, under the rules of the route that saves them. */
export const reviewFormSchema = createReviewerTestCaseInputSchema.pick({
  input: true,
  expectedOutput: true,
})

export type ReviewedTestCase = z.output<typeof reviewFormSchema>
