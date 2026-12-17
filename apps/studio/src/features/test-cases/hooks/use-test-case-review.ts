import {
  type ProjectParamsDto,
  type TestCaseInputDraftOutputDto,
  testCaseInputModeSchema,
} from "@bayes-platform/studio-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm, useWatch } from "react-hook-form"
import { z } from "zod"
import { useAnonymizeTestCaseText, useDraftTestCaseInput } from "../api/mutations"

/** The input and the expected answer of the record, as the person reviews them. */
const reviewFormSchema = z.object({
  inputMode: testCaseInputModeSchema,
  input: z.string().trim().min(1),
  expectedOutput: z.string().trim().min(1),
  isAnonymized: z.boolean(),
})

export type ReviewedTestCase = z.output<typeof reviewFormSchema>

export type TestCaseReviewOptions = {
  project: ProjectParamsDto
  agentMessageId: string
  /** The last message of the person and the turns before it, which the modes rely on. */
  inputDraft: TestCaseInputDraftOutputDto
  expectedOutput: string
  /** Whether the save is on its way. */
  isSaving: boolean
}

/**
 * The form of the second step of saving a test case, and what an LLM writes into its input:
 * another mode drafts the input again, and Anonymize takes the personal data out of it.
 */
export function useTestCaseReview({
  project,
  agentMessageId,
  inputDraft,
  expectedOutput,
  isSaving,
}: TestCaseReviewOptions) {
  const redraft = useDraftTestCaseInput(project, agentMessageId)
  const anonymize = useAnonymizeTestCaseText(project, agentMessageId)
  const form = useForm({
    resolver: zodResolver(reviewFormSchema),
    defaultValues: {
      inputMode: inputDraft.inputMode,
      input: inputDraft.input,
      expectedOutput,
      isAnonymized: false,
    },
  })
  const inputMode = useWatch({ control: form.control, name: "inputMode" })
  const isAnonymized = useWatch({ control: form.control, name: "isAnonymized" })
  // The input is locked while an LLM writes it.
  const isWriting = redraft.isPending || anonymize.isPending

  const replaceInput = (input: string, isNowAnonymized: boolean) => {
    form.setValue("input", input, { shouldDirty: true, shouldValidate: true })
    form.setValue("isAnonymized", isNowAnonymized)
  }

  const handleInputMode = (nextMode: ReviewedTestCase["inputMode"]) => {
    anonymize.reset()
    if (nextMode === "lastMessage") {
      redraft.reset()
      form.setValue("inputMode", nextMode)
      replaceInput(inputDraft.lastUserMessage, false)
      return
    }
    // The mode changes with the text: a draft that fails leaves both, and a new click tries again.
    redraft.mutate(nextMode, {
      onSuccess: (drafted) => {
        form.setValue("inputMode", nextMode)
        replaceInput(drafted.input, false)
      },
    })
  }

  const handleAnonymize = () =>
    anonymize.mutate(form.getValues("input"), {
      onSuccess: (text) => replaceInput(text, true),
    })

  return {
    form,
    inputMode,
    isAnonymized,
    isWriting,
    isBusy: isWriting || isSaving,
    isRedrafting: redraft.isPending,
    hasRedraftFailed: redraft.isError,
    isAnonymizing: anonymize.isPending,
    hasAnonymizeFailed: anonymize.isError,
    handleInputMode,
    handleAnonymize,
  }
}

export type TestCaseReview = ReturnType<typeof useTestCaseReview>
