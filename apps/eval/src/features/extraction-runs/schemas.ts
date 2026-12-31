import {
  extractionRunKeyMappingEntryInputSchema,
  weeklyTimeSchema,
} from "@bayes-platform/eval-contracts"
import { z } from "zod"
import { isRunScopeValid, runRepetitionsSchema, runScopeShape } from "@/lib/run-scope"
import { isKeyMappingComplete } from "./key-mapping"

/**
 * The form that starts an evaluation of an extraction agent: the version to evaluate, how its
 * fields read, how many records to ask, and how many times to run it.
 */
export const extractionRunFormSchema = z
  .object({
    weekly: weeklyTimeSchema.nullable(),
    versionId: z.uuid(),
    keyMapping: z.array(extractionRunKeyMappingEntryInputSchema).refine(isKeyMappingComplete),
    ...runScopeShape,
    repetitions: runRepetitionsSchema,
  })
  .refine(isRunScopeValid, { path: ["limitedCount"] })
