import {
  type CampaignSessionParamsDto,
  type CreateReviewerTestCaseInputDto,
  EvalReviewerTestCasesRoutes,
  type TestCaseInputModeDto,
} from "@bayes-platform/eval-contracts"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  conversationDatasetRecordsQueryOptions,
  projectConversationDatasetsQueryOptions,
} from "@/features/conversation-datasets"
import { apiRequest } from "@/lib/api-client"
import type { TestCaseJudgement, TestCaseReply } from "../test-cases"

/**
 * Drafts a test case from a reply: its input, in the mode that suits the conversation, and its
 * expected answer. A good answer is its own; an LLM writes the one of a bad answer, from what the
 * person said is wrong.
 */
export function useDraftTestCase(session: CampaignSessionParamsDto, reply: TestCaseReply) {
  const { agentMessageId, answer } = reply
  return useMutation({
    mutationFn: async ({ verdict, comment }: TestCaseJudgement) => {
      const [inputDraft, expectedOutput] = await Promise.all([
        apiRequest(EvalReviewerTestCasesRoutes.draftInput, {
          params: session,
          body: { agentMessageId, inputMode: null },
        }),
        verdict === "good"
          ? answer
          : apiRequest(EvalReviewerTestCasesRoutes.draftExpectedOutput, {
              params: session,
              body: { agentMessageId, comment },
            }).then((draft) => draft.expectedOutput),
      ])
      return { inputDraft, expectedOutput }
    },
  })
}

/** Drafts the input again, in the mode the person picked. */
export function useDraftTestCaseInput(session: CampaignSessionParamsDto, agentMessageId: string) {
  return useMutation({
    mutationFn: (inputMode: TestCaseInputModeDto) =>
      apiRequest(EvalReviewerTestCasesRoutes.draftInput, {
        params: session,
        body: { agentMessageId, inputMode },
      }),
  })
}

/** Takes the personal data out of the input. */
export function useAnonymizeTestCaseInput(
  session: CampaignSessionParamsDto,
  agentMessageId: string,
) {
  return useMutation({
    mutationFn: (text: string) =>
      apiRequest(EvalReviewerTestCasesRoutes.anonymize, {
        params: session,
        body: { agentMessageId, text },
      }),
  })
}

/** Saves a test case, then reads again the datasets and the records of the one it joined. */
export function useSaveTestCase(session: CampaignSessionParamsDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (testCase: CreateReviewerTestCaseInputDto) =>
      apiRequest(EvalReviewerTestCasesRoutes.createOne, { params: session, body: testCase }),
    onSettled: (_saved, _error, { datasetId }) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: projectConversationDatasetsQueryOptions(session).queryKey,
        }),
        ...(datasetId === null
          ? []
          : [
              queryClient.invalidateQueries({
                queryKey: conversationDatasetRecordsQueryOptions({ ...session, datasetId })
                  .queryKey,
              }),
            ]),
      ]),
  })
}
