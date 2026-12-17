import type {
  CampaignSessionParamsDto,
  TestCaseInputDraftOutputDto,
  TestCaseInputModeDto,
} from "@bayes-platform/eval-contracts"
import { zodResolver } from "@hookform/resolvers/zod"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { useAnonymizeTestCaseInput, useDraftTestCaseInput } from "../api/mutations"
import { reviewFormSchema } from "../schemas"

export type TestCaseReviewOptions = {
  session: CampaignSessionParamsDto
  agentMessageId: string
  inputDraft: TestCaseInputDraftOutputDto
  expectedOutput: string
}

/**
 * The form of the second step, and what rewrites its input: another mode drafts it again, and
 * Anonymize takes the personal data out of it. The input is locked meanwhile.
 */
export function useTestCaseReview({
  session,
  agentMessageId,
  inputDraft,
  expectedOutput,
}: TestCaseReviewOptions) {
  const redraft = useDraftTestCaseInput(session, agentMessageId)
  const anonymize = useAnonymizeTestCaseInput(session, agentMessageId)
  const [inputMode, setInputMode] = useState(inputDraft.inputMode)
  const [isAnonymized, setIsAnonymized] = useState(false)
  const form = useForm({
    resolver: zodResolver(reviewFormSchema),
    defaultValues: { input: inputDraft.input, expectedOutput },
  })

  const replaceInput = (input: string, isNowAnonymized: boolean) => {
    form.setValue("input", input, { shouldDirty: true, shouldValidate: true })
    setIsAnonymized(isNowAnonymized)
  }

  const handleInputMode = (nextMode: TestCaseInputModeDto) => {
    anonymize.reset()
    // The draft came with the last message: no need to ask for it.
    if (nextMode === "lastMessage") {
      redraft.reset()
      setInputMode(nextMode)
      replaceInput(inputDraft.lastUserMessage, false)
      return
    }
    // The mode changes with the text: a draft that fails leaves both, and a new click tries again.
    redraft.mutate(nextMode, {
      onSuccess: (drafted) => {
        setInputMode(nextMode)
        replaceInput(drafted.input, false)
      },
    })
  }

  const handleAnonymize = () => {
    redraft.reset()
    anonymize.mutate(form.getValues("input"), {
      onSuccess: (anonymized) => replaceInput(anonymized.text, true),
    })
  }

  return {
    form,
    inputMode,
    isAnonymized,
    isRedrafting: redraft.isPending,
    hasRedraftFailed: redraft.isError,
    isAnonymizing: anonymize.isPending,
    hasAnonymizeFailed: anonymize.isError,
    handleInputMode,
    handleAnonymize,
  }
}

export type TestCaseReview = ReturnType<typeof useTestCaseReview>
