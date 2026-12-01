import { z } from "zod"

/**
 * What the safety review page shows, as its URL keeps it: the tab, the session open in the
 * panel, and the category whose sessions are listed with their page. A value that does not fit
 * falls back to none.
 */
export const safetyReviewSearchSchema = z.object({
  tab: z.enum(["session-id", "by-category"]).default("session-id").catch("session-id"),
  /** The session read in the panel. */
  session: z.uuid().optional().catch(undefined),
  /** A category of the project, or `uncategorized`. */
  category: z.string().optional().catch(undefined),
  /** The page of the category's sessions, from 1. */
  page: z.number().int().min(1).default(1).catch(1),
})

export type SafetyReviewSearch = z.output<typeof safetyReviewSearchSchema>

/** The id a reviewer pastes to open a session: only a malformed id makes the field fail. */
export const sessionLookupSchema = z.object({ agentSessionId: z.string().trim().pipe(z.uuid()) })
