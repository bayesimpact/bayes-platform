import { projectParamsSchema } from "@bayes-platform/chat-contracts"
import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { PROJECT_PATH } from "../common/params.dto"
import {
  anonymizedTestCaseTextOutputSchema,
  anonymizeTestCaseTextInputSchema,
  createdTestCaseOutputSchema,
  createTestCaseInputSchema,
  draftTestCaseExpectedOutputInputSchema,
  draftTestCaseInputInputSchema,
  testCaseDatasetOutputSchema,
  testCaseExpectedOutputDraftOutputSchema,
  testCaseInputDraftOutputSchema,
} from "./test-cases.dto"

const testCasesPath = `${PROJECT_PATH}/evaluation-conversation-test-cases`

/**
 * What saves a reply of an agent as a record of a conversation dataset: the routes the Studio of
 * apps/web calls, at their own paths.
 */
export const StudioTestCasesRoutes = {
  /** The conversation datasets of a project, which a test case can join. */
  getDatasets: defineSchemaRoute({
    method: "get",
    path: `${PROJECT_PATH}/evaluation-conversation-datasets`,
    params: projectParamsSchema,
    response: z.array(testCaseDatasetOutputSchema),
  }),
  createOne: defineSchemaRoute({
    method: "post",
    path: testCasesPath,
    params: projectParamsSchema,
    body: createTestCaseInputSchema,
    response: createdTestCaseOutputSchema,
  }),
  draftInput: defineSchemaRoute({
    method: "post",
    path: `${testCasesPath}/draft-input`,
    params: projectParamsSchema,
    body: draftTestCaseInputInputSchema,
    response: testCaseInputDraftOutputSchema,
  }),
  draftExpectedOutput: defineSchemaRoute({
    method: "post",
    path: `${testCasesPath}/draft-expected-output`,
    params: projectParamsSchema,
    body: draftTestCaseExpectedOutputInputSchema,
    response: testCaseExpectedOutputDraftOutputSchema,
  }),
  anonymize: defineSchemaRoute({
    method: "post",
    path: `${testCasesPath}/anonymize`,
    params: projectParamsSchema,
    body: anonymizeTestCaseTextInputSchema,
    response: anonymizedTestCaseTextOutputSchema,
  }),
}
