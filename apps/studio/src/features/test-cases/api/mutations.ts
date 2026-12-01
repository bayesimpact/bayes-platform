import {
  type CreateTestCaseInputDto,
  type ProjectParamsDto,
  StudioTestCasesRoutes,
  type TestCaseInputModeDto,
} from "@bayes-platform/studio-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { apiRequest } from "@/lib/api-client"
import type { TestCaseJudgement, TestCaseSource } from "../test-cases"
import { testCaseDatasetsQueryOptions } from "./queries"

/**
 * Drafts a test case from a reply: its input, in the mode that suits the conversation, and the
 * answer to aim for. A good answer is its own reference; an LLM writes the reference of a bad
 * one from what the person said is wrong.
 */
export function useDraftTestCase(project: ProjectParamsDto, source: TestCaseSource) {
  return useMutation({
    mutationFn: async (judgement: TestCaseJudgement) => {
      const { agentMessageId } = source
      const [inputDraft, expectedOutput] = await Promise.all([
        apiRequest(StudioTestCasesRoutes.draftInput, {
          params: project,
          body: { agentMessageId, inputMode: null },
        }),
        judgement.verdict === "good"
          ? source.answer
          : apiRequest(StudioTestCasesRoutes.draftExpectedOutput, {
              params: project,
              body: { agentMessageId, comment: judgement.comment },
            }).then((draft) => draft.expectedOutput),
      ])
      return { inputDraft, expectedOutput }
    },
  })
}

/** Drafts the input of a test case again, in the mode the person picked. */
export function useDraftTestCaseInput(project: ProjectParamsDto, agentMessageId: string) {
  return useMutation({
    mutationFn: (inputMode: TestCaseInputModeDto) =>
      apiRequest(StudioTestCasesRoutes.draftInput, {
        params: project,
        body: { agentMessageId, inputMode },
      }),
  })
}

/** Takes the personal data out of the input of a test case. */
export function useAnonymizeTestCaseText(project: ProjectParamsDto, agentMessageId: string) {
  return useMutation({
    mutationFn: async (text: string) => {
      const anonymized = await apiRequest(StudioTestCasesRoutes.anonymize, {
        params: project,
        body: { agentMessageId, text },
      })
      return anonymized.text
    },
  })
}

/** Saves a test case, then reads the project's datasets again: a new one may have joined them. */
export function useSaveTestCase(project: ProjectParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (testCase: CreateTestCaseInputDto) =>
      apiRequest(StudioTestCasesRoutes.createOne, { params: project, body: testCase }),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: testCaseDatasetsQueryOptions(project).queryKey }),
  })
}
