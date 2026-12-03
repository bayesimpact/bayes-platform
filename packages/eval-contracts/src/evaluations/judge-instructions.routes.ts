import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { PROJECT_PATH, projectParamsSchema } from "../common/params.dto"
import {
  judgeInstructionInputSchema,
  judgeInstructionOutputSchema,
  judgeInstructionsOutputSchema,
} from "./judge-instructions.dto"

const JUDGE_INSTRUCTIONS_PATH = `${PROJECT_PATH}/judge-instructions`

/** The judge's prompt and the instructions a project's evaluators saved for it. */
export const EvalJudgeInstructionsRoutes = {
  getAll: defineSchemaRoute({
    method: "get",
    path: JUDGE_INSTRUCTIONS_PATH,
    params: projectParamsSchema,
    response: judgeInstructionsOutputSchema,
  }),
  /** Saves the instructions of a run, which then points at them. */
  createOne: defineSchemaRoute({
    method: "post",
    path: JUDGE_INSTRUCTIONS_PATH,
    params: projectParamsSchema,
    body: judgeInstructionInputSchema,
    response: judgeInstructionOutputSchema,
  }),
}
