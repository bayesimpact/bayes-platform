export const testCaseKeys = {
  all: ["test-cases"] as const,
  /** The conversation datasets of a project. */
  datasets: (projectId: string) => [...testCaseKeys.all, "datasets", projectId] as const,
}
