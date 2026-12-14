import {
  DESK_UI_READ_PERMISSION,
  EVAL_REPEATED_RUNS_FEATURE_FLAG,
  EVALUATION_UI_READ_PERMISSION,
  PROJECT_READ_PERMISSION,
} from "@bayes-platform/eval-contracts"
import { describe, expect, it } from "vitest"
import { hasProjectFeature, listEvaluationProjects } from "./evaluation-projects"

const blue = { id: crypto.randomUUID(), name: "Blue organization" }
const amber = { id: crypto.randomUUID(), name: "Amber organization" }

const project = (
  name: string,
  organizationId: string,
  permissions: string[] = [PROJECT_READ_PERMISSION, EVALUATION_UI_READ_PERMISSION],
) => ({ id: crypto.randomUUID(), name, organizationId, permissions, featureFlags: [] as string[] })

describe("listEvaluationProjects", () => {
  it("keeps the projects that grant evaluation.ui.read, sorted by organization then project", () => {
    const projects = [
      project("Reports", blue.id),
      project("Support", amber.id),
      project("Pricing", blue.id),
      project("Billing", blue.id, [PROJECT_READ_PERMISSION, DESK_UI_READ_PERMISSION]),
    ]

    const evaluationProjects = listEvaluationProjects(projects, [blue, amber])

    expect(
      evaluationProjects.map((evaluationProject) => [
        evaluationProject.organization.name,
        evaluationProject.name,
      ]),
    ).toEqual([
      ["Amber organization", "Support"],
      ["Blue organization", "Pricing"],
      ["Blue organization", "Reports"],
    ])
  })

  it("leaves out a project whose organization the person cannot read", () => {
    expect(listEvaluationProjects([project("Pricing", crypto.randomUUID())], [blue])).toEqual([])
  })
})

describe("hasProjectFeature", () => {
  const evaluationProject = {
    id: crypto.randomUUID(),
    name: "Pricing",
    permissions: [],
    featureFlags: [] as string[],
    organization: blue,
  }

  it("is true when the project has the flag", () => {
    const flagged = { ...evaluationProject, featureFlags: [EVAL_REPEATED_RUNS_FEATURE_FLAG] }

    expect(hasProjectFeature(flagged, EVAL_REPEATED_RUNS_FEATURE_FLAG)).toBe(true)
  })

  it("is false when the project does not have it", () => {
    expect(hasProjectFeature(evaluationProject, EVAL_REPEATED_RUNS_FEATURE_FLAG)).toBe(false)
  })
})
