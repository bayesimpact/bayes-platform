import { z } from "zod"

/**
 * The search params of the page of an agent's feedback: `rating` keeps the feedback that says
 * one thing, the reported problems or the good answers. A value it does not know keeps all.
 */
export const feedbackSearchSchema = z.object({
  rating: z.enum(["negative", "positive"]).optional().catch(undefined),
})
