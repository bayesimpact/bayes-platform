import { defineSchemaRoute } from "@bayes-platform/schema-route"
import { z } from "zod"
import { PROJECT_PATH, projectParamsSchema } from "../common/params.dto"
import { judgeInstructionInputSchema, judgeInstructionOutputSchema } from "./judge-instructions.dto"

const JUDGE_INSTRUCTIONS_PATH = `${PROJECT_PATH}/judge-instructions`

/** The instructions for the judge that a project's evaluators saved. */
export const EvalJudgeInstructionsRoutes = {
  /** The project's saved instructions, newest first. */
  getAll: defineSchemaRoute({
    method: "get",
    path: JUDGE_INSTRUCTIONS_PATH,
    params: projectParamsSchema,
    response: z.array(judgeInstructionOutputSchema),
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
