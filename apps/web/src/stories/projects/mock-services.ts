import type {
  MyProject,
  Project,
  ProjectAgentSessionCategoryRevision,
  RetentionSweepRuns,
} from "@/common/features/projects/projects.models"
import type { IProjectsSpi } from "@/common/features/projects/projects.spi"

/** A projects service that returns what the story seeded, and changes nothing. */
export function buildMockProjectsService(
  overrides: {
    projects?: Project[]
    myProjects?: MyProject[]
    retentionSweepRuns?: RetentionSweepRuns
    categoryRevisions?: ProjectAgentSessionCategoryRevision[]
  } = {},
): IProjectsSpi {
  const notInThisStory = async (): Promise<never> => {
    throw new Error("This story does not change projects")
  }
  return {
    createOne: notInThisStory,
    async getAll() {
      return overrides.projects ?? []
    },
    async getAllMine() {
      return overrides.myProjects ?? []
    },
    updateOne: notInThisStory,
    deleteOne: notInThisStory,
    async getRetentionSweepRuns() {
      return overrides.retentionSweepRuns ?? { nextRunAt: Date.now(), runs: [] }
    },
    addProjectAgentSessionCategory: notInThisStory,
    updateProjectAgentSessionCategory: notInThisStory,
    async getProjectAgentSessionCategoryRevisions() {
      return overrides.categoryRevisions ?? []
    },
    deleteProjectAgentSessionCategory: notInThisStory,
  }
}
