export const safetyReviewKeys = {
  all: ["safety-review"] as const,
  /** A page of the sessions a category tagged. */
  sessions: (agentId: string, categoryId: string, page: number) =>
    [...safetyReviewKeys.all, agentId, "sessions", categoryId, page] as const,
}
