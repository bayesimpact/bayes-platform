import { z } from "zod"

/** The permission to open the trace of a session, which the platform grants across projects. */
export { TRACE_READ_PERMISSION } from "@bayes-platform/permissions"

/** The signed-in person, as `GET me` returns them. The app reads only these fields. */
export const meUserOutputSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  /** The permissions the person holds on the platform itself, such as reading traces. */
  globalPermissions: z.array(z.string()),
  /** The agents whose conversations the person may read for a safety review. */
  conversationReviewAgentIds: z.array(z.string()),
  /** Whether the person accepted the current terms, which the app asks for before anything. */
  termsAccepted: z.boolean(),
})

/** A document of the terms the person accepts: where to read it, and its version. */
export const termsDocumentOutputSchema = z.object({
  url: z.string(),
  version: z.number(),
})

export const meOutputSchema = z.object({
  user: meUserOutputSchema,
  currentTerms: z.object({
    generalConditions: termsDocumentOutputSchema,
    privacyPolicy: termsDocumentOutputSchema,
    aiUsagePolicy: termsDocumentOutputSchema,
  }),
})

export type MeUserOutputDto = z.output<typeof meUserOutputSchema>
export type MeOutputDto = z.output<typeof meOutputSchema>
export type TermsDocumentOutputDto = z.output<typeof termsDocumentOutputSchema>

/** The person accepts the general conditions and the privacy policy, and chooses for AI usage. */
export const acceptTermsInputSchema = z.strictObject({
  aiUsagePolicyAccepted: z.boolean(),
})

export type AcceptTermsInputDto = z.input<typeof acceptTermsInputSchema>

export const acceptTermsOutputSchema = z.object({ success: z.boolean() })
